#!/usr/bin/env python3
"""Delete the oldest Overlap events once Firestore storage reaches 95% of its limit."""

import json
import os
import sys
from collections.abc import Mapping
from datetime import datetime, timedelta, timezone

DEFAULT_STORAGE_LIMIT_BYTES = 1024 ** 3  # Firestore Spark plan: 1 GiB
DEFAULT_THRESHOLD_RATIO = 0.95
EVENT_SUBCOLLECTIONS = ("participants", "locks")
STORAGE_METRIC = "firestore.googleapis.com/storage/data_and_index_storage_bytes"


def _string_size(value):
    return len(value.encode("utf-8")) + 1


def _value_size(value):
    if isinstance(value, bool):
        return 1
    if isinstance(value, int) or isinstance(value, float):
        return 8
    if isinstance(value, str):
        return _string_size(value)
    if isinstance(value, (bytes, bytearray)):
        return len(value)
    if isinstance(value, datetime):
        return 8
    if value is None:
        return 1
    if isinstance(value, Mapping):
        return sum(_string_size(k) + _value_size(v) for k, v in value.items())
    if isinstance(value, (list, tuple)):
        return sum(_value_size(v) for v in value)
    raise TypeError(f"Unsupported Firestore value type: {type(value).__name__}")


def document_size(snapshot):
    """Return Firestore's documented lower-bound size for a document in bytes."""
    name_size = sum(_string_size(part) for part in snapshot.reference.path.split("/")) + 16
    fields = snapshot.to_dict() or {}
    fields_size = sum(_string_size(k) + _value_size(v) for k, v in fields.items())
    return name_size + fields_size + 32


def event_size(snapshot):
    """Return the combined document size of an event and its subcollection data."""
    total = document_size(snapshot)
    for collection_id in EVENT_SUBCOLLECTIONS:
        for child in snapshot.reference.collection(collection_id).stream():
            total += document_size(child)
    return total


def parse_storage_bytes(payload):
    latest = {}
    for index, series in enumerate(payload.get("timeSeries", [])):
        points = series.get("points") or []
        if not points:
            continue
        point = max(points, key=lambda p: p.get("interval", {}).get("endTime", ""))
        value = point.get("value", {})
        if "int64Value" in value:
            latest[index] = int(value["int64Value"])
        elif "doubleValue" in value:
            latest[index] = int(value["doubleValue"])
    return sum(latest.values())


def _rfc3339(value):
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def get_storage_bytes(session, project_id, now=None):
    end = now or datetime.now(timezone.utc)
    start = end - timedelta(minutes=10)
    response = session.get(
        f"https://monitoring.googleapis.com/v3/projects/{project_id}/timeSeries",
        params={
            "filter": (
                f'metric.type="{STORAGE_METRIC}" '
                'AND resource.type="firestore.googleapis.com/Database" '
                'AND resource.labels.database_id="(default)"'
            ),
            "interval.startTime": _rfc3339(start),
            "interval.endTime": _rfc3339(end),
        },
        timeout=30,
    )
    if not response.ok:
        raise RuntimeError(
            f"Monitoring API request failed ({response.status_code}): {response.text[:500]}"
        )
    return parse_storage_bytes(response.json())


def trim_to_cap(db, session, project_id, limit_bytes, threshold_ratio):
    threshold_bytes = int(limit_bytes * threshold_ratio)
    used_bytes = get_storage_bytes(session, project_id)
    print(
        f"Firestore storage: {used_bytes:,} / {limit_bytes:,} bytes "
        f"({used_bytes / limit_bytes:.2%}); threshold {threshold_ratio:.0%}"
    )
    if used_bytes < threshold_bytes:
        return 0

    # Document sizes are a lower bound on what Firestore actually frees because
    # index entries also consume storage, so this cannot leave the cap exceeded.
    bytes_to_free = used_bytes - threshold_bytes + 1
    freed_bytes = 0
    deleted = 0
    while freed_bytes < bytes_to_free:
        oldest = list(
            db.collection("events").order_by("createdAt").limit(25).stream()
        )
        if not oldest:
            print("No events left to delete; Firestore may still contain non-event data.")
            break
        for snapshot in oldest:
            size = event_size(snapshot)
            event_id = snapshot.id
            db.recursive_delete(snapshot.reference)
            freed_bytes += size
            deleted += 1
            print(f"Deleted oldest event {event_id} (freed at least {size:,} bytes)")
            if freed_bytes >= bytes_to_free:
                break
    print(f"Cleanup finished: deleted {deleted} event(s), freed >= {freed_bytes:,} bytes")
    return deleted


def main():
    raw_service_account = os.environ.get("FIREBASE_SERVICE_ACCOUNT")
    if not raw_service_account:
        print("FIREBASE_SERVICE_ACCOUNT is not set", file=sys.stderr)
        return 1
    try:
        service_account_info = json.loads(raw_service_account)
    except json.JSONDecodeError as exc:
        print(f"FIREBASE_SERVICE_ACCOUNT is not valid JSON: {exc}", file=sys.stderr)
        return 1
    project_id = service_account_info.get("project_id")
    if not project_id:
        print("FIREBASE_SERVICE_ACCOUNT has no project_id", file=sys.stderr)
        return 1

    if not 0 < DEFAULT_THRESHOLD_RATIO <= 1:
        print("Invalid storage threshold ratio", file=sys.stderr)
        return 1

    from google.auth.transport.requests import AuthorizedSession
    from google.cloud import firestore
    from google.oauth2 import service_account

    credentials = service_account.Credentials.from_service_account_info(
        service_account_info,
        scopes=["https://www.googleapis.com/auth/cloud-platform"],
    )
    db = firestore.Client(
        project=project_id,
        database="(default)",
        credentials=credentials,
    )
    session = AuthorizedSession(credentials)
    trim_to_cap(
        db,
        session,
        project_id,
        DEFAULT_STORAGE_LIMIT_BYTES,
        DEFAULT_THRESHOLD_RATIO,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
