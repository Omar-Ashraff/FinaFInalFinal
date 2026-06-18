import json
import uuid

from fastapi.testclient import TestClient
from fixtures import make_result
import main
from database import SessionLocal
from models import PipelineJob

client = TestClient(main.app)


def _seed_job(result=None, status="completed"):
    job_id = str(uuid.uuid4())
    db = SessionLocal()
    db.add(PipelineJob(id=job_id, status=status,
                       result=json.dumps(result or make_result()) if status == "completed" else None))
    db.commit()
    db.close()
    return job_id


def test_patch_persists_and_snapshots_original():
    job_id = _seed_job()
    edited = make_result()
    edited["strategies"][0]["content"]["facebook_ad"] = "MY EDIT"
    r = client.patch(f"/pipeline/result/{job_id}", json={"result": edited})
    assert r.status_code == 200
    got = client.get(f"/pipeline/result/{job_id}").json()
    assert got["strategies"][0]["content"]["facebook_ad"] == "MY EDIT"
    orig = client.get(f"/pipeline/result/{job_id}?original=true").json()
    assert orig["strategies"][0]["content"]["facebook_ad"] == "old fb"


def test_second_patch_keeps_first_snapshot():
    job_id = _seed_job()
    e1 = make_result(); e1["strategies"][0]["content"]["facebook_ad"] = "EDIT 1"
    client.patch(f"/pipeline/result/{job_id}", json={"result": e1})
    e2 = make_result(); e2["strategies"][0]["content"]["facebook_ad"] = "EDIT 2"
    client.patch(f"/pipeline/result/{job_id}", json={"result": e2})
    orig = client.get(f"/pipeline/result/{job_id}?original=true").json()
    assert orig["strategies"][0]["content"]["facebook_ad"] == "old fb"
    got = client.get(f"/pipeline/result/{job_id}").json()
    assert got["strategies"][0]["content"]["facebook_ad"] == "EDIT 2"


def test_patch_unknown_job_404():
    r = client.patch(f"/pipeline/result/{uuid.uuid4()}", json={"result": {}})
    assert r.status_code == 404


def test_patch_incomplete_job_400():
    job_id = _seed_job(status="running")
    r = client.patch(f"/pipeline/result/{job_id}", json={"result": {}})
    assert r.status_code == 400
