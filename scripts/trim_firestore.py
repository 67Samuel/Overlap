#!/usr/bin/env python3
"""Delete the oldest Overlap events once Firestore storage reaches 95% of its limit."""

import json
import os
import sys
from collections.abc import Mapping
from datetime import datetime

DEFAULT_STORAGE_LIMIT_BYTES = 1024 ** 3  # Firestore Spark plan: 1 GiB
DEFAULT_THRESHOLD_RATIO = 0.95
STORAGE_SAFETY_RATIO = 0.0005  # Trigger just under 95% to cover Firestore metadata overhead.
EVENT_SUBCOLLECTIONS = ("participants", "locks")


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


def document_stored_bytes(snapshot):
    """Estimate a document's Firestore storage, including default single-field indexes."""
    parts = snapshot.reference.path.split("/")
    name_size = sum(_string_size(part) for part in parts) + 16
    parent_size = 0 if len(parts) <= 2 else sum(_string_size(part) for part in parts[:-2]) + 16
    fields = snapshot.to_dict() or {}

    total = name_size + 32
    for field, value in fields.items():
        value_size = _value_size(value)
        field_size = _string_size(field)
        total += field_size + value_size

        # Firestore indexes each array element plus the array itself (even when empty).
        if isinstance(value, (list, tuple)):
            indexed_sizes = [_value_size(item) for item in value] + [value_size]
        else:
            indexed_sizes = [value_size]
        for indexed_size in indexed_sizes:
            # One collection-scoped and one collection-group-scoped single-field entry.
            total += name_size + parent_size + field_size + indexed_size + 32
            total += name_size + field_size + indexed_size + 48
    return total


def event_stored_bytes(snapshot):
    """Return the combined storage of an event and its participants and locks."""
    total = document_stored_bytes(snapshot)
    for collection_id in EVENT_SUBCOLLECTIONS:
        for child in snapshot.reference.collection(collection_id).stream():
            total += document_stored_bytes(child)
    return total


def get_storage_bytes(db):
    total = 0
    for snapshot in db.collection("events").stream():
        total += event_stored_bytes(snapshot)
    # Accounts only store saved-link IDs, but those documents count toward Spark storage.
    for snapshot in db.collection("users").stream():
        total += document_stored_bytes(snapshot)
    return total


def trim_to_cap(db, limit_bytes, threshold_ratio):
    trigger_bytes = int(limit_bytes * threshold_ratio) - int(limit_bytes * STORAGE_SAFETY_RATIO)
    used_bytes = get_storage_bytes(db)
    print(
        f"Estimated Firestore storage (events + users): {used_bytes:,} / {limit_bytes:,} bytes "
        f"({used_bytes / limit_bytes:.2%}); threshold {threshold_ratio:.0%}"
    )
    if used_bytes < trigger_bytes:
        return 0

    bytes_to_free = used_bytes - trigger_bytes + 1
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
            size = event_stored_bytes(snapshot)
            event_id = snapshot.id
            db.recursive_delete(snapshot.reference)
            freed_bytes += size
            deleted += 1
            print(f"Deleted oldest event {event_id} (freed about {size:,} bytes)")
            if freed_bytes >= bytes_to_free:
                break
    print(f"Cleanup finished: deleted {deleted} event(s), freed about {freed_bytes:,} bytes")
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
    trim_to_cap(db, DEFAULT_STORAGE_LIMIT_BYTES, DEFAULT_THRESHOLD_RATIO)
    return 0


if __name__ == "__main__":
    sys.exit(main())
