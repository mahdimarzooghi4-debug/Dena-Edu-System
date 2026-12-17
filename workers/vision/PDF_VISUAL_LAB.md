# Local PDF visual-input lab

`local_pdf_page.py` samples the *image plane* of a picked textbook page from
the exact bytes of a reviewed, flattened local PDF derivative. It keeps the
digest, 1-based page and bounded RGB raster together in memory. It does not
include text extraction, OCR, document upload, visual recognition or learner
access. For verification on Linux with system Poppler and util-linux:

```sh
cd workers/vision
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest -v test_local_pdf_page
```

The test constructs two image-only pages in an automatically removed
temporary directory. One contains a blue triangle and the other a red bar
chart; assertions check the decoded pixels of each exact page and reject
a wrong document digest, an out-of-range page, remote and trailing paths,
a symlink, and a document declaring an active script. Nothing from the
fixture is persisted or uploaded.

## Before integrating real textbooks

Run the patched Poppler renderer in a separate offline, least-privilege
worker. Pre-approve a flattened derivative, verify rights for use by this
system, and resolve it only from trusted private storage; hashing and
Poppler metadata checks are not a complete PDF sanitization boundary.
The helper rejects encrypted documents and detected JavaScript, hides
annotations and never launches a browser/PDF viewer. Keep the original
source and approved derivative digests in the review ledger. Require
authenticated edition/page authorization before extraction, recheck after
extracting, before publishing derivatives, and during learner retrieval.
No unsigned evidence, alternative OCR answer, or silent fallback is
authorized by this lab. Real textbook/model accuracy is unverified.
