# Company Knowledge Search Engine

A full-stack document search engine that lets you upload company documents (PDF, DOCX, TXT) and search them two ways: traditional **keyword search** and **semantic ("smart") search** powered by local, offline text embeddings.

## Why two search modes?

Keyword search (SQL `LIKE`) is fast and simple, but it only matches literal text. If a policy document says "vacation policy" and someone searches "time off," keyword search finds nothing — the words don't match, even though the *meaning* does.

Semantic search solves this by converting both the document text and the search query into numeric vectors ("embeddings") that capture meaning, not just words. Text with similar meaning produces similar vectors, so "time off" and "vacation policy" end up close together in vector space — even though they share no words.

## How it works

### Keyword search
1. The query is split into words.
2. Each word is matched against chunk text using SQL `LIKE '%word%'` (case-insensitive).
3. A chunk must contain **all** query words to be returned (AND logic).

### Semantic search
1. On upload, each document is split into ~500-word chunks.
2. Each chunk is passed through a local embedding model (`Xenova/all-MiniLM-L6-v2`, running via [`@xenova/transformers`](https://github.com/xenova/transformers.js)) that outputs a 384-dimensional vector representing its meaning.
3. When you search, your query is embedded the same way.
4. **Cosine similarity** is computed between the query vector and every chunk vector. Cosine similarity measures the angle between two vectors — a value close to 1 means "pointing in a very similar direction" (similar meaning), close to 0 means unrelated.
5. Results are sorted by similarity score, filtered to a minimum threshold (0.3) so unrelated queries don't return noise, and the top 10 are returned.

This all runs **locally**, with no external API calls or API keys — the model downloads once (~90MB) and is cached for future use.

## Tech stack

- **Backend**: Node.js, Express, `better-sqlite3` (SQLite), `multer` (file uploads), `pdf-parse` / `mammoth` (text extraction), `@xenova/transformers` (local embeddings)
- **Frontend**: React (Vite), `axios`

## Project structure