
const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const bookSchema = require("./schema");

const START_URL = "https://books.toscrape.com/";

const CACHE_DIR = path.join(__dirname, "../cache");
const OUTPUT_DIR = path.join(__dirname, "../output");

let lastRequestTime = 0;

const report = {
    start_time: new Date().toISOString(),
    duration_seconds: 0,
    pages_fetched: 0,
    cache_hits: 0,
    valid_records: 0,
    invalid_records: 0,
    failed_pages: 0
};

const failedPages = [];

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Fetch a page with caching, timeout and one retry
async function getPage(url, cacheFile) {
    if (fs.existsSync(cacheFile)) {
        const html = fs.readFileSync(cacheFile, "utf-8");

        report.cache_hits++;

        console.log(`CACHE HIT: ${url}`);

        return html;
    }

    for (let attempt = 1; attempt <= 2; attempt++) {
        const elapsed = Date.now() - lastRequestTime;

        if (lastRequestTime > 0 && elapsed < 500) {
            await delay(500 - elapsed);
        }

        try {
            const response = await axios.get(url, {
                timeout: 5000,
                headers: {
                    "User-Agent": "AdithyanScraper/1.0"
                },
                validateStatus: () => true
            });

            lastRequestTime = Date.now();

            if (response.status === 200) {
                const html = response.data;

                fs.writeFileSync(cacheFile, html);

                report.pages_fetched++;

                console.log(`FETCH: ${url}`);

                return html;
            }

            const error = new Error(
                `HTTP ${response.status} for ${url}`
            );

            if (
                response.status >= 500 &&
                response.status <= 599 &&
                attempt === 1
            ) {
                console.log("Server error. Retrying once...");
                await delay(1000);
                continue;
            }

            throw error;

        } catch (error) {
            lastRequestTime = Date.now();

            const isTimeout =
                error.code === "ECONNABORTED" ||
                error.code === "ETIMEDOUT";

            const isServerError =
                error.response &&
                error.response.status >= 500;

            if (
                attempt === 1 &&
                (isTimeout || isServerError)
            ) {
                console.log("Temporary failure. Retrying once...");
                await delay(1000);
                continue;
            }

            throw error;
        }
    }

    throw new Error("Request failed after retry");
}

// Discover books from the first three catalogue pages
async function discoverBooks() {
    let currentUrl = START_URL;

    const books = new Map();
    let cataloguePages = 0;

    while (cataloguePages < 3 && currentUrl) {
        cataloguePages++;

        const cacheFile = path.join(
            CACHE_DIR,
            `catalogue-page-${cataloguePages}.html`
        );

        const html = await getPage(currentUrl, cacheFile);
        const $ = cheerio.load(html);

        $("article.product_pod h3 a").each((index, element) => {
            const href = $(element).attr("href");

            if (href) {
                const bookUrl = new URL(href, currentUrl).href;

                if (!books.has(bookUrl)) {
                    books.set(bookUrl, currentUrl);
                }
            }
        });

        const nextHref = $("li.next a").attr("href");

        currentUrl = nextHref && cataloguePages < 3
            ? new URL(nextHref, currentUrl).href
            : null;
    }

    console.log("\n--- Discovery Summary ---");
    console.log(`catalogue_pages=${cataloguePages}`);
    console.log(`discovered=${books.size}`);
    console.log(`unique_urls=${books.size}`);

    return books;
}

// Extract one book's information
async function extractBook(bookUrl, sourcePage) {
    const hash = crypto
        .createHash("sha256")
        .update(bookUrl)
        .digest("hex");

    const cacheFile = path.join(
        CACHE_DIR,
        `book-${hash}.html`
    );

    const html = await getPage(bookUrl, cacheFile);
    const $ = cheerio.load(html);

    const title = $("h1").first().text().trim();

    const priceText = $(".product_main .price_color")
        .first().text().trim();

    const availabilityText = $(".product_main .availability")
        .first().text().trim();

    const ratingClass = $(".product_main .star-rating")
        .attr("class");

    const ratingText = ratingClass
        ? ratingClass.split(/\s+/).find(
            value => value !== "star-rating"
        ) || null
        : null;

    const description = $("#product_description")
        .next("p")
        .text()
        .trim() || null;

    return {
        title: title || null,
        product_url: bookUrl,
        price_text: priceText || null,
        availability_text: availabilityText || null,
        rating_text: ratingText,
        description: description,
        source_page: sourcePage,
        fetched_at: new Date().toISOString()
    };
}

// Convert raw data into clean data
function normalizeBook(record) {
    const priceMatch = record.price_text?.match(/[\d,.]+/);

    const price = priceMatch
        ? Number(priceMatch[0].replace(/,/g, ""))
        : NaN;

    return {
        ...record,
        price_gbp: price
    };
}

// Main scraper pipeline
async function main() {
    const startTime = Date.now();

    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });

    const books = await discoverBooks();

    const rawRecords = [];
    const validBooks = [];
    const invalidBooks = [];

    // Process each book independently
    for (const [bookUrl, sourcePage] of books) {
        console.log(`\nProcessing: ${bookUrl}`);

        try {
            const record = await extractBook(bookUrl, sourcePage);

            rawRecords.push(record);

            const normalized = normalizeBook(record);
            const result = bookSchema.safeParse(normalized);

            if (result.success) {
                validBooks.push(result.data);
            } else {
                invalidBooks.push({
                    record: normalized,
                    errors: result.error.issues.map(issue => ({
                        field: issue.path.join("."),
                        message: issue.message
                    }))
                });
            }

        } catch (error) {
            console.error(`FAILED: ${bookUrl}`);
            console.error(error.message);

            failedPages.push({
                url: bookUrl,
                reason: error.message
            });
        }
    }

    // Save raw records
    fs.writeFileSync(
        path.join(OUTPUT_DIR, "raw-books.json"),
        JSON.stringify(rawRecords, null, 2)
    );

    // Save valid records
    fs.writeFileSync(
        path.join(OUTPUT_DIR, "books.json"),
        JSON.stringify(validBooks, null, 2)
    );

    // Save validation errors
    fs.writeFileSync(
        path.join(OUTPUT_DIR, "errors.json"),
        JSON.stringify(invalidBooks, null, 2)
    );

    // Complete report
    report.duration_seconds = Number(
        ((Date.now() - startTime) / 1000).toFixed(2)
    );

    report.valid_records = validBooks.length;
    report.invalid_records = invalidBooks.length;
    report.failed_pages = failedPages.length;

    report.end_time = new Date().toISOString();
    report.failed_page_details = failedPages;

    fs.writeFileSync(
        path.join(OUTPUT_DIR, "run-report.json"),
        JSON.stringify(report, null, 2)
    );

    console.log("\n========== RUN REPORT ==========");
    console.log(`pages_fetched=${report.pages_fetched}`);
    console.log(`cache_hits=${report.cache_hits}`);
    console.log(`valid_records=${report.valid_records}`);
    console.log(`invalid_records=${report.invalid_records}`);
    console.log(`failed_pages=${report.failed_pages}`);
    console.log(`duration_seconds=${report.duration_seconds}`);
    console.log("================================");
}

main().catch(error => {
    console.error("Fatal scraper error:", error.message);
    process.exitCode = 1;
});
