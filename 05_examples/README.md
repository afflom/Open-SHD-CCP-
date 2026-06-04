# Sample SHD-CCP packages

Real, ready-to-inspect `.shdccp` containers. Each is a genuine artifact produced
by the CLI (not a placeholder) and carries a UOR `uor` identity block, so it can
be verified and round-tripped.

## `seed-sample.shdccp`

Encoded from [`seed-sample.json`](seed-sample.json) — a small "seed/intent"
document in the spirit of the Seed Hypothesis (a generative function descriptor
plus parameters; *the intent of geometry, not the geometry*).

```bash
# Inspect (shows the κ-labels)
node ../01_protocol/shdccp.js info   seed-sample.shdccp

# Verify identity (κ-labels + witness) and payload digests
node ../01_protocol/shdccp.js verify seed-sample.shdccp        # → Result: PASS

# Decode and confirm a byte-identical round-trip
node ../01_protocol/shdccp.js decode seed-sample.shdccp restored.json --force
diff seed-sample.json restored.json && echo "byte-identical"
```

> Note: this sample is a **format demonstrator**. The source is only a few
> hundred bytes, so the container is not smaller than the input — container
> framing + manifest + the UOR block dominate at this size. Compression ratios
> are meaningful on real-world inputs; see `benchmark`.

Regenerate it at any time:

```bash
node ../01_protocol/shdccp.js encode seed-sample.json seed-sample.shdccp --codec auto
```
