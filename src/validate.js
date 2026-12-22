
const fs = require("fs");
const path = require("path");

const bookSchema = require("./schema");

const OUTPUT_DIR = path.join(__dirname, "../output");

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

function validateBooks() {
    const rawFile = path.join(OUTPUT_DIR, "raw-books.json");

    if (!fs.existsSync(rawFile)) {
        throw new Error("raw-books.json not found. Run Stage 3 first.");
    }

    const rawBooks = JSON.parse(
        fs.readFileSync(rawFile, "utf-8")
    );

    const validBooks = [];
    const invalidBooks = [];

    const seenUrls = new Set();

    for (const record of rawBooks) {
        // Use product URL as the unique identity
        if (seenUrls.has(record.product_url)) {
            continue;
        }

        seenUrls.add(record.product_url);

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
    }

    // Save valid records
    fs.writeFileSync(
        path.join(OUTPUT_DIR, "books.json"),
        JSON.stringify(validBooks, null, 2)
    );

    // Save invalid records with reasons
    fs.writeFileSync(
        path.join(OUTPUT_DIR, "errors.json"),
        JSON.stringify(invalidBooks, null, 2)
    );

    console.log("\n--- Validation Summary ---");
    console.log(`raw_records=${rawBooks.length}`);
    console.log(`valid_records=${validBooks.length}`);
    console.log(`invalid_records=${invalidBooks.length}`);
}

try {
    validateBooks();
} catch (error) {
    console.error("Validation error:", error.message);
    process.exitCode = 1;
}
