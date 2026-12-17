# Isolated video-frame sampler for Dena

This lab prototype decodes the **image track** of an explicitly preapproved
local MP4. It does not need speech, subtitles or text; it returns bounded
RGB frames and their requested seek offsets in memory. Offsets are requests
to seek, not measured source presentation timestamps. It does not recognize
shapes, compute chart values, train a model, or display anything to students.

Run on Linux with Python 3 and trusted system FFmpeg/ffprobe:

```sh
cd workers/vision
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest -v
```

The test creates a short synthetic MP4 with no narration or text. It checks
a reference bar and the later appearance of a second bar by their actual
decoded pixels, and checks invalid digest, offset and path rejection. The
fixture is temporary. The sampler accepts no URL, rejects symlinks, verifies
the entire video SHA-256 against the supplied approved digest and decodes that
same copy. It caps bytes, duration, seek offsets, frame count and output size.
Only the reviewed, isolated worker environment may execute the decoder; do not
deploy this lab module or treat matching a checksum as a rights grant.

## Before wiring real Dena lessons

- Use the existing exact course/asset/permission-event resolver for each ready
  video. Require that the institution's approved use includes visual
  derivatives; fail closed if the scope is not confirmed. Resolve bytes only
  from trusted private same-installation storage with a stable approved
  digest. Recheck the exact grant and source after extraction, before review,
  and before every retrieval; revoke and remove derivatives on revocation.
- Isolate and pin the offline decoder. No raw image, source bytes or operator
  identifier in application logs, artifacts or public storage. Bind derived
  evidence to the exact source digest and permission event before publication.
- Separately verify a real local visual model, reviewed shapes/diagrams and
  student entitlement on a synthetic before/after fixture whose correct
  answer cannot be determined from narration. No external API or transcript
  substitute. Student UI and visual-model acceptance are not in this slice.

## Local vision handoff acceptance

The sibling private harness is off by default. Its fixed transport is a token-
protected process at IPv4 loopback port 8000, not a configurable remote URL.
It sends exactly two bounded images on one synthetic visual question. Tests
mock the response while verifying that fixed-endpoint requests actually contain
PNG data from the video in order and in reverse order. A redirect or malformed
response yields no answer. This does not claim that a model can infer the answer.

For a real model evaluation, run the chosen pinned local vision model without
external egress and provision the lab's enable/model/token settings through the
local operator environment. Use a held-out silent clip with rising chart,
the same frames reversed in a second clip, and a no-chart control. Require
rising, falling and unknown respectively before evaluating varied shapes,
colours and timing against human-reviewed expected results. Do not copy
course videos, private keys or learner identifiers into this evaluation.
