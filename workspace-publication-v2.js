"use strict";

const WorkspacePublicationV2 = (() => {

    const models = ["CS145", "CS133"];
    const stages = ["INI", "EOL", "QUIT"];

    function validCount(value) {

        return Number.isSafeInteger(value) &&
               value >= 0;
    }

    function validAverage(value) {

        return typeof value === "number" &&
               Number.isFinite(value) &&
               value >= 0;
    }

    function validDate(value) {

        if (
            typeof value !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(value)
        ) return false;

        const parsed = new Date(
            value + "T00:00:00Z"
        );

        return Number.isFinite(parsed.getTime()) &&
               parsed.toISOString().slice(0, 10) === value;
    }

    function sanitize(analytics) {

        if (
            !analytics ||
            !Array.isArray(analytics.statistics) ||
            !Array.isArray(analytics.trend)
        ) {
            throw new Error(
                "Invalid analytics structure"
            );
        }

        const statistics = [];
        const daily = new Map();

        const topKeys = new Set();
        const trendKeys = new Set();
        const categories = new Map();

        for (const row of analytics.statistics) {

            if (
                !models.includes(row.model) ||
                !stages.includes(row.stage) ||
                !validCount(row.rank) ||
                row.rank < 1 ||
                row.rank > 3 ||
                !validCount(row.errors)
            ) {
                throw new Error(
                    "Invalid TOP record"
                );
            }

            const key = JSON.stringify([
                row.model,
                row.stage,
                row.rank
            ]);

            if (topKeys.has(key)) {
                throw new Error(
                    "Duplicate TOP record"
                );
            }

            topKeys.add(key);

            statistics.push({
                model: row.model,
                stage: row.stage,
                rank: row.rank,
                errors: row.errors
            });
        }

        for (const row of analytics.trend) {

            if (
                !models.includes(row.model) ||
                !validDate(row.date) ||
                typeof row.category !== "string" ||
                !row.category.trim() ||
                !validCount(row.errors) ||
                !validAverage(row.average)
            ) {
                throw new Error(
                    "Invalid trend record"
                );
            }

            const key = JSON.stringify([
                row.model,
                row.date,
                row.category
            ]);

            if (trendKeys.has(key)) {
                throw new Error(
                    "Duplicate trend record"
                );
            }

            trendKeys.add(key);

            if (!categories.has(row.model)) {
                categories.set(
                    row.model,
                    new Set()
                );
            }

            categories.get(row.model).add(
                row.category
            );

            const dailyKey = JSON.stringify([
                row.model,
                row.date
            ]);

            if (!daily.has(dailyKey)) {

                daily.set(dailyKey, {
                    model: row.model,
                    date: row.date,
                    errors: 0,
                    average: 0,
                    count: 0
                });
            }

            const item = daily.get(dailyKey);

            item.errors += row.errors;
            item.average += row.average;
            item.count++;

            if (
                !validCount(item.errors) ||
                !validAverage(item.average)
            ) {
                throw new Error(
                    "Trend aggregation overflow"
                );
            }
        }

        const trend = [];

        for (const item of daily.values()) {

            if (
                item.count !==
                categories.get(item.model).size
            ) {
                throw new Error(
                    "Incomplete daily category data"
                );
            }

            trend.push({
                model: item.model,
                date: item.date,
                errors: item.errors,
                average: item.average
            });
        }

        statistics.sort((a, b) =>
            models.indexOf(a.model) -
            models.indexOf(b.model) ||
            stages.indexOf(a.stage) -
            stages.indexOf(b.stage) ||
            a.rank - b.rank
        );

        trend.sort((a, b) =>
            models.indexOf(a.model) -
            models.indexOf(b.model) ||
            a.date.localeCompare(b.date)
        );

        if (!statistics.length && !trend.length) {

            throw new Error(
                "No model statistics available"
            );
        }

        return {
            schema_version: 2,
            prepared_at: new Date().toISOString(),
            statistics,
            trend
        };
    }

    async function prepare(documentId) {

        const analytics =
            await WorkspaceModels.getModelAnalytics(
                documentId
            );

        if (
            Array.isArray(analytics.warnings) &&
            analytics.warnings.length
        ) {
            throw new Error(
                "Source analytics contains warnings"
            );
        }

        return sanitize(analytics);
    }

    return Object.freeze({
        prepare,
        sanitize
    });

})();
