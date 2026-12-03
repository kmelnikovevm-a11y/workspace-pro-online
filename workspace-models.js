"use strict";

const WorkspaceModels = (() => {

    const supportedModels = ["cs145", "cs133"];

    const text = value => String(value ?? "").trim();

    const validCount = value =>
        Number.isSafeInteger(value) && value >= 0;

    const validAverage = value =>
        typeof value === "number" &&
        Number.isFinite(value) && value >= 0;

    function normalizeDate(value, workbook) {

        if (typeof value === "number") {

            const parsed = XLSX.SSF.parse_date_code(value, {
                date1904: !!workbook.Workbook?.WBProps?.date1904
            });

            if (!parsed) return null;

            value = [
                String(parsed.y).padStart(4, "0"),
                String(parsed.m).padStart(2, "0"),
                String(parsed.d).padStart(2, "0")
            ].join("-");
        }

        const date = text(value);

        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return null;
        }

        const parsed = new Date(date + "T00:00:00Z");

        if (!Number.isFinite(parsed.getTime())) return null;

        return parsed.toISOString().slice(0, 10) === date
            ? date : null;
    }

    function readModelTrend(workbook, model) {

        const sheet = workbook.Sheets["Trend " + model];

        if (!sheet) return [];

        const rows = XLSX.utils.sheet_to_json(sheet, {
            header: 1,
            defval: null,
            raw: true,
            range: 0
        });

        const headerIndex = rows.findIndex(row =>
            row.some((value, i) =>
                text(value).toLowerCase() === "date" &&
                text(row[i + 1]).toLowerCase() === "errors per day" &&
                text(row[i + 2]).toLowerCase() === "7-day average"
            )
        );

        if (headerIndex < 1) {
            throw new Error("Trend header not found: " + model);
        }

        const headers = rows[headerIndex];
        const names = rows[headerIndex - 1];

        const dateCol = headers.findIndex((value, i) =>
            text(value).toLowerCase() === "date" &&
            text(headers[i + 1]).toLowerCase() === "errors per day" &&
            text(headers[i + 2]).toLowerCase() === "7-day average"
        );

        const categories = [];
        const categoryNames = new Set();

        for (let col = dateCol + 1; col < headers.length; col += 2) {

            if (
                text(headers[col]).toLowerCase() !== "errors per day" ||
                text(headers[col + 1]).toLowerCase() !== "7-day average"
            ) break;

            const name = text(names[col]);

            if (!name || categoryNames.has(name)) {
                throw new Error("Invalid category: " + model);
            }

            categoryNames.add(name);

            categories.push({
                name,
                countCol: col,
                averageCol: col + 1
            });
        }

        if (!categories.length) {
            throw new Error("No trend categories: " + model);
        }

        const result = [];
        const seen = new Set();

        for (const row of rows.slice(headerIndex + 1)) {

            const rawDate = row[dateCol];

            if (rawDate === null || rawDate === undefined ||
                rawDate === "") continue;

            const date = normalizeDate(rawDate, workbook);

            if (!date) {
                throw new Error("Invalid trend date: " + model);
            }

            if (seen.has(date)) {
                throw new Error("Duplicate trend date: " + model);
            }

            seen.add(date);

            for (const category of categories) {

                const errors = row[category.countCol];
                const average = row[category.averageCol];

                if (!validCount(errors) || !validAverage(average)) {
                    throw new Error("Invalid trend values: " + model);
                }

                result.push({
                    model: model.toUpperCase(),
                    date,
                    category: category.name,
                    errors,
                    average
                });
            }
        }

        return result;
    }

    async function getModelAnalytics(id) {

        const workbook = await WorkspaceEngine.readWorkbook(id);

        const comparison =
            await WorkspaceComparison.getComparisonData(id);

        const trend = [];

        for (const model of supportedModels) {
            trend.push(...readModelTrend(workbook, model));
        }

        const statistics = comparison.top_errors.map(row => {

            if (!validCount(row.errors) ||
                !Number.isInteger(row.rank) ||
                row.rank < 1 || row.rank > 3) {
                throw new Error("Invalid statistics record");
            }

            return {
                model: row.model.toUpperCase(),
                stage: row.stage,
                rank: row.rank,
                errors: row.errors
            };
        });

        return {
            models: comparison.models.map(model =>
                model.toUpperCase()
            ),
            statistics,
            trend,
            warnings: comparison.warnings
        };
    }

    return Object.freeze({
        getModelAnalytics,
        readModelTrend
    });

})();
