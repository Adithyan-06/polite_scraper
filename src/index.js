
const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const START_URL = "https://books.toscrape.com/";

const CACHE_DIR = path.join(__dirname, "../cache");
const OUTPUT_DIR = path.join(__dirname, "../output");

let lastRequestTime = 0;

// Wait before making another real request
function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Fetch HTML or read it from cache
async function getPage(url, cacheFile) {
    if (fs.existsSync(cacheFile)) {
        const html = fs.readFileSync(cacheFile, "utf-8");

        console.log(`CACHE HIT: ${url}`);
        console.log(`Response size: ${Buffer.byteLength(html)} bytes`);

        return html;
    }

    const elapsed = Date.now() - lastRequestTime;

    if (lastRequestTime > 0 && elapsed < 500) {
        await delay(500 - elapsed);
    }

    const response = await axios.get(url, {
        timeout: 5000,
        headers: {
            "User-Agent": "AdithyanScraper/1.0"
        },
        validateStatus: () => true
    });

    lastRequestTime = Date.now();

    if (response.status !== 200) {
        throw new Error(`Request failed: ${response.status}`);
    }

    const html = response.data;

    fs.writeFileSync(cacheFile, html);

    console.log(`FETCH: ${url}`);
    console.log(`Response size: ${Buffer.byteLength(html)} bytes`);

    return html;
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

// Extract information from an individual book page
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
        .first()
        .text()
        .trim();

    const availabilityText = $(".product_main .availability")
        .first()
        .text()
        .trim();

    const ratingClass = $(".product_main .star-rating")
        .attr("class");

    const ratingText = ratingClass
        ? ratingClass.split(/\s+/).find(value => value !== "star-rating") || null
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

// Main function
async function main() {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });

    const books = await discoverBooks();

    const rawRecords = [];

    for (const [bookUrl, sourcePage] of books) {
        console.log(`\nExtracting: ${bookUrl}`);

        const record = await extractBook(bookUrl, sourcePage);

        rawRecords.push(record);
    }

    const outputFile = path.join(
        OUTPUT_DIR,
        "raw-books.json"
    );

    fs.writeFileSync(
        outputFile,
        JSON.stringify(rawRecords, null, 2)
    );

    console.log("\n--- First Raw Record ---");
    console.log(JSON.stringify(rawRecords[0], null, 2));

    console.log("\n--- Extraction Summary ---");
    console.log(`detail_pages=${rawRecords.length}`);
}

main().catch(error => {
    console.error("Scraper error:", error.message);
});
