"use strict";

const WorkspacePublicationValidatorV2 = (() => {

    const models = ["CS145", "CS133"];
    const stages = ["INI", "EOL", "QUIT"];

    const maxStatistics = 18;
    const maxTrend = 10000;

    function fail(message) {

        throw new Error(message);
    }

    function validCount(value) {

        return Number.isSafeInteger(value) &&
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

    function checkFields(value, required, optional = []) {

        if (
            !value ||
            typeof value !== "object" ||
            Array.isArray(value)
        ) {
            fail("Invalid object");
        }

        const allowed = new Set([
            ...required,
            ...optional
        ]);

        for (const key of Object.keys(value)) {

            if (!allowed.has(key)) {
                fail("Unexpected public field");
            }
        }

        for (const key of required) {

            if (
                !Object.prototype.hasOwnProperty.call(
                    value, key
                )
            ) {
                fail("Required public field missing");
            }
        }
    }

    function validate(data) {

        checkFields(
            data,
            [
                "schema_version",
                "prepared_at",
                "statistics",
                "trend"
            ],
            ["demo", "period_top"]
        );

        if (data.schema_version !== 2) {

            fail("Unsupported schema version");
        }

        if (
            typeof data.prepared_at !== "string" ||
            !Number.isFinite(
                Date.parse(data.prepared_at)
            )
        ) {
            fail("Invalid preparation timestamp");
        }

        if (
            Object.prototype.hasOwnProperty.call(
                data, "demo"
            ) &&
            typeof data.demo !== "boolean"
        ) {
            fail("Invalid demo flag");
        }

        if (
            !Array.isArray(data.statistics) ||
            !Array.isArray(data.trend)
        ) {
            fail("Invalid public data structure");
        }

        if (
            data.statistics.length > maxStatistics ||
            data.trend.length > maxTrend
        ) {
            fail("Public record limit exceeded");
        }

        if (
            !data.statistics.length &&
            !data.trend.length
        ) {
            fail("Empty public statistics");
        }

        const statistics = [];
        const trend = [];

        const topKeys = new Set();
        const trendKeys = new Set();

        for (const row of data.statistics) {

            checkFields(row, [
                "model",
                "stage",
                "rank",
                "errors"
            ]);

            if (
                !models.includes(row.model) ||
                !stages.includes(row.stage) ||
                !validCount(row.rank) ||
                row.rank < 1 ||
                row.rank > 3 ||
                !validCount(row.errors)
            ) {
                fail("Invalid public TOP record");
            }

            const key = JSON.stringify([
                row.model,
                row.stage,
                row.rank
            ]);

            if (topKeys.has(key)) {

                fail("Duplicate public TOP record");
            }

            topKeys.add(key);

            statistics.push({
                model: row.model,
                stage: row.stage,
                rank: row.rank,
                errors: row.errors
            });
        }

        for (const row of data.trend) {

            checkFields(row, [
                "model",
                "date",
                "errors",
                "average"
            ]);

            if (
                !models.includes(row.model) ||
                !validDate(row.date) ||
                !validCount(row.errors) ||
                typeof row.average !== "number" ||
                !Number.isFinite(row.average) ||
                row.average < 0
            ) {
                fail("Invalid public trend record");
            }

            const key = JSON.stringify([
                row.model,
                row.date
            ]);

            if (trendKeys.has(key)) {

                fail("Duplicate public trend record");
            }

            trendKeys.add(key);

            trend.push({
                model: row.model,
                date: row.date,
                errors: row.errors,
                average: row.average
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

        const result = {
            schema_version: 2,
            prepared_at: data.prepared_at,
            statistics,
            trend
        };

        if (
            Object.prototype.hasOwnProperty.call(
                data, "demo"
            )
        ) {
            result.demo = data.demo;
        }

        if (Object.prototype.hasOwnProperty.call(data, "period_top")) {
            result.period_top = WorkspacePeriodTop.validate(data.period_top, trend);
        }

        return result;
    }

    return Object.freeze({validate});

})();
