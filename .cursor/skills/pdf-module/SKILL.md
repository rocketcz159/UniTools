---
name: pdf-module
description: Defines requirements for building PDF features in UniTools, covering large files, batch processing, drag & drop, progress, cancellation, error handling, metadata preservation, async operations, and native Rust libraries. Use when implementing or modifying any PDF feature (merge, split, compress, convert, watermark, protect, organize).
---

# PDF Module

Every PDF feature must support:

Large files

Batch processing

Drag & Drop

Progress indicator

Cancellation

Error handling

Preserve metadata whenever possible.

Operations must run asynchronously.

Never freeze UI.

Prefer native Rust libraries over JavaScript.
