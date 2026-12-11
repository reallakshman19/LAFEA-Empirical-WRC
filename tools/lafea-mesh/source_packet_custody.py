"""Keep the generating packet identity with a native mesh; mismatches remain inspectable."""
import hashlib
import json


def packet_identity(raw):
    packet = json.loads(raw)
    return {"sourcePacketSha256": hashlib.sha256(raw).hexdigest(),
            "sourceRevision": packet["revision"],
            "sourceBinding": packet.get("sourceBinding"),
            "units": packet["units"]}


def return_identity(raw, manifest):
    supplied = packet_identity(raw)
    warnings = []
    bound = (bool(manifest.get("sourcePacketSha256"))
             and manifest.get("sourcePacketSha256") == supplied["sourcePacketSha256"]
             and manifest.get("sourceRevision") == supplied["sourceRevision"]
             and manifest.get("sourceBinding") == supplied["sourceBinding"]
             and manifest.get("units") == supplied["units"])
    if not bound:
        warnings.append("Generating packet identity does not match or is missing; returned mesh is unbound for engineering use. Geometry inspection remains available.")
    if not supplied["sourceBinding"]:
        warnings.append("Source packet has no model binding; geometry inspection only.")
    return {"sourceRevision": manifest["sourceRevision"],
            "sourceBinding": manifest.get("sourceBinding") if bound else None,
            "sourcePacketSha256": manifest.get("sourcePacketSha256"),
            "units": manifest["units"]}, warnings
