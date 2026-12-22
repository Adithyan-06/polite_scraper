# Books to Scrape – Web Scraping Pipeline

A polite web scraping pipeline built using Node.js. It collects book information from the first three catalogue pages of Books to Scrape, extracts individual book details, validates the data and stores clean JSON records.

## Tech Stack

- Node.js – JavaScript runtime
- Axios – HTTP requests
- Cheerio – HTML parsing
- Zod – Data validation

## Target Classification

- **Website:** https://books.toscrape.com/
- **Website type:** Public scraping practice sandbox.
- **Purpose:** Learn responsible web scraping and data extraction.
- **Scope:** First 3 catalogue pages only (60 books).
- **Data collected:** Book title, product URL, price, availability, rating, description, source page and fetch timestamp.

Books to Scrape is specifically designed for practising web scraping. Its catalogue data is publicly accessible and does not require JavaScript rendering.

### Robots.txt

- URL: https://books.toscrape.com/robots.txt
- Result: [Insert your actual terminal result here.]

I will not reuse this code on another site without checking its rules and terms first.

## Project Structure

```text
scraper/
├── src/
│   ├── index.js
│   ├── schema.js
│   └── validate.js
├── cache/
├── output/
│   ├── raw-books.json
│   ├── books.json
│   ├── errors.json
│   └── run-report.json
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

## Installation

Clone the repository and navigate to the scraper directory.

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd YOUR_REPOSITORY_NAME/scraper
npm install
```

## Running the Scraper

```bash
npm start
```

The scraper discovers the first three catalogue pages, collects book URLs, fetches individual book details, validates records and generates JSON output.

## Record Schema

Each normalized book record contains:

| Field | Type | Description |
|---|---|---|
| title | String | Book title |
| product_url | String | Canonical HTTPS product URL |
| price_text | String | Original price |
| price_gbp | Number | Normalized price in GBP |
| availability_text | String | Stock information |
| rating_text | String | Rating from One to Five |
| description | String / Null | Book description |
| source_page | String | Catalogue page URL |
| fetched_at | String | ISO 8601 timestamp |

Records are validated using Zod before being stored.

Invalid records are written to `errors.json` with validation reasons.

## Politeness and Reliability

The scraper follows these rules:

- Identifies itself using a custom User-Agent.
- Uses a 5-second request timeout.
- Checks HTTP status codes before parsing HTML.
- Waits at least 500 milliseconds between real requests.
- Caches downloaded HTML to avoid unnecessary requests.
- Retries timeouts and server errors once.
- Does not retry 403 or 404 responses.
- Handles individual page failures without stopping the entire run.

## Output Files

- `raw-books.json` – Extracted raw book records.
- `books.json` – Validated and normalized book records.
- `errors.json` – Records that failed validation.
- `run-report.json` – Summary of the scraping run.

The cache directory is excluded from Git.

## Sample Run Report

Paste the actual contents of your generated `output/run-report.json` here.

## Why No Browser Was Needed

The data is already available in the HTML returned by the server, so using a browser would only add unnecessary cost and complexity.

## Ethical Considerations

This project targets a dedicated scraping practice sandbox. Always prefer official APIs when available, never bypass logins, paywalls or access restrictions, and collect only the information necessary for the intended purpose.

## Limitations

This scraper only processes the first three catalogue pages and uses a simple retry mechanism with a fixed delay. It is intended for learning and is not a production-scale crawler.