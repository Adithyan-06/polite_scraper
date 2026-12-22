
const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs");
const path = require("path");

const START_URL = "https://books.toscrape.com/";
const CACHE_DIR = path.join(__dirname, "../cache");

let lastRequestTime = 0;

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function getPage(url, pageNumber) {
    const cacheFile = path.join(
        CACHE_DIR,
        `catalogue-page-${pageNumber}.html`
    );

    if (fs.existsSync(cacheFile)) {
        const html = fs.readFileSync(cacheFile, "utf-8");

        console.log(`CACHE HIT: Page ${pageNumber}`);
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

    console.log(`FETCH: Page ${pageNumber}`);
    console.log(`Response size: ${Buffer.byteLength(html)} bytes`);

    return html;
}

async function discoverBooks() {
    fs.mkdirSync(CACHE_DIR, { recursive: true });

    let currentUrl = START_URL;

    const bookUrls = new Set();
    let cataloguePages = 0;

    while (cataloguePages < 3 && currentUrl) {
        cataloguePages++;

        console.log(`\nProcessing catalogue page ${cataloguePages}`);

        const html = await getPage(currentUrl, cataloguePages);
        const $ = cheerio.load(html);

        // Collect book links
        $("article.product_pod h3 a").each((index, element) => {
            const href = $(element).attr("href");

            if (href) {
                const absoluteUrl = new URL(href, currentUrl).href;
                bookUrls.add(absoluteUrl);
            }
        });

        // Find the next catalogue page
        const nextHref = $("li.next a").attr("href");

        if (nextHref && cataloguePages < 3) {
            currentUrl = new URL(nextHref, currentUrl).href;
        } else {
            currentUrl = null;
        }
    }

    console.log("\n--- Discovery Summary ---");
    console.log(`catalogue_pages=${cataloguePages}`);
    console.log(`discovered=${bookUrls.size}`);
    console.log(`unique_urls=${bookUrls.size}`);

    return [...bookUrls];
}

discoverBooks().catch(error => {
    console.error("Scraper error:", error.message);
});
