
const axios = require("axios");
const fs = require("fs");
const path = require("path");

const URL = "https://books.toscrape.com/";
const CACHE_FILE = path.join(__dirname, "../cache/catalogue-page-1.html");

async function fetchPage() {
    if (fs.existsSync(CACHE_FILE)) {
        const html = fs.readFileSync(CACHE_FILE, "utf-8");

        console.log("CACHE HIT");
        console.log(`Response size: ${Buffer.byteLength(html)} bytes`);

        return html;
    }

    const response = await axios.get(URL, {
        timeout: 5000,
        headers: {
            "User-Agent": "AdithyanScraper/1.0"
        },
        validateStatus: () => true
    });

    if (response.status !== 200) {
        throw new Error(`Request failed with status ${response.status}`);
    }

    const html = response.data;

    fs.writeFileSync(CACHE_FILE, html);

    console.log("FETCH");
    console.log(`Response size: ${Buffer.byteLength(html)} bytes`);

    return html;
}

fetchPage().catch(error => {
    console.error("Scraper error:", error.message);
});
