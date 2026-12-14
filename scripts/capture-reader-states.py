import json
import os
import sys
import tempfile
from pathlib import Path

os.environ.setdefault("SOURCEANT_HOME", tempfile.mkdtemp())

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402

from src.api.routes import requirements, specs  # noqa: E402
from src.auth import get_current_user  # noqa: E402
from src.core import narration  # noqa: E402
from src.core.flowspec.drafting import review_change  # noqa: E402
from src.core.flowspec.store import SQLSpecRepository  # noqa: E402
from src.core.narration.voices import OpenAICompatibleVoice  # noqa: E402
from src.core.requirements import SQLRequirementsRepository  # noqa: E402
from src.core.requirements.acceptance_sql import SQLAcceptanceRepository  # noqa: E402

SOURCE = Path(
    "src/tests/fixtures/flowspec/conformance/cases/shoplite-checkout.flow"
).read_text()
CHANGED = SOURCE.replace(
    "charge the order total to the card", "charge the order total to the saved card"
)


class Readers:
    def __init__(self, silent):
        self.silent = silent

    def generate_structured(self, prompt, schema, *, purpose="text"):
        if self.silent:
            self.silent = False
            raise TimeoutError("The model provider timed out")
        return json.dumps({"findings": []})


engine = create_engine(f"sqlite:///{tempfile.mkdtemp()}/specs.db")
store = SQLRequirementsRepository(engine, create_schema=True)
spec_store = SQLSpecRepository(engine, create_schema=True)
acceptance = SQLAcceptanceRepository(engine, create_schema=True)
app = FastAPI()
app.include_router(requirements.router, prefix="/api/requirements")
app.include_router(specs.router, prefix="/api/specs")
app.dependency_overrides[get_current_user] = lambda: {
    "user_id": 7,
    "scope": {"workspace_id": "one"},
}
app.dependency_overrides[requirements.get_requirements] = lambda: store
app.dependency_overrides[specs.get_specs] = lambda: spec_store
app.dependency_overrides[specs.optional_acceptance] = lambda: acceptance
app.dependency_overrides[requirements.get_acceptance] = lambda: acceptance
requirements.connected_names = lambda user: []
requirements.grouping = lambda: None

out = {}
path = "/api/specs/shoplite-checkout"
with TestClient(app) as client:

    def keep(name, response):
        assert response.status_code < 400, response.text
        out[name] = response.json()
        return out[name]["data"]

    narration.voice_for = lambda configuration: None
    saved = keep("unreviewed", client.put(path, json={"source": SOURCE}))
    keep("narration_off", client.get(f"{path}/narration"))
    approved = keep(
        "approved_narration_off",
        client.post(
            f"{path}/approve?narrate=1", json={"revision": saved["current_revision"]}
        ),
    )
    narration.voice_for = lambda configuration: OpenAICompatibleVoice(
        "http://127.0.0.1:8880/v1", "af_heart", "kokoro"
    )
    keep("narration_none", client.get(f"{path}/narration"))

    keep(
        "results",
        client.post(
            "/api/requirements/results",
            json={
                "source_ref": "https://ci.example/runs/1",
                "results": [
                    {
                        "requirement_id": "FR-PlaceOrder.charge",
                        "outcome": "passed",
                        "tests": ["test_shop::test_charges_the_card"],
                    }
                ],
            },
        ),
    )
    assert client.put(path, json={"source": CHANGED}).status_code == 200
    changed = keep("changed", client.get(path))
    keep("changed_list", client.get("/api/specs"))
    keep(
        "historical",
        client.get(path, params={"revision": approved["approved_revision"]}),
    )
    keep(
        "historical_document",
        client.get(
            f"{path}/document", params={"revision": approved["approved_revision"]}
        ),
    )

    scope = requirements.write_scope(
        {"user_id": 7, "scope": {"workspace_id": "one"}}, ""
    )
    for name, readers in (("reviewed", Readers(False)), ("incomplete", Readers(True))):
        review = review_change(readers, "Charge the saved card", SOURCE, CHANGED)
        spec_store.set_review(
            scope, "shoplite-checkout", changed["current_revision"], review
        )
        keep(name, client.get(path))

json.dump(out, sys.stdout, sort_keys=True)
sys.stdout.write("\n")
