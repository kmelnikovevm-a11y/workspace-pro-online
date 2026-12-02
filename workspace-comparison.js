"use strict";

const WorkspaceComparison = (() => {

    const stages = ["INI", "EOL", "QUIT"];

    const text = value => String(value ?? "").trim();

    const validCount = value =>
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 0;

    async function getComparisonData(id) {

        const document = WorkspaceEngine.listDocuments()
            .find(item => item.id === id);

        if (!document) {
            throw new Error("Document not found.");
        }

        const workbook = await WorkspaceEngine.readWorkbook(id);

        const blocks = [];
        const top_errors = [];
        const models = [];
        const warnings = [];

        for (const model of ["cs145", "cs133"]) {

            const sheetName = "Statistics " + model;
            const sheet = workbook.Sheets[sheetName];

            if (!sheet) {
                warnings.push("Missing sheet: " + sheetName);
                continue;
            }

            models.push(model);

            const rows = XLSX.utils.sheet_to_json(sheet, {
                header: 1,
                defval: null,
                raw: true
            });

            let section = null;
            let blockHeader = false;
            let dtcHeader = false;

            for (const cells of rows) {

                const first = text(cells[0]);

                const header = Array.from(
                    {length: 5},
                    (_, i) => text(cells[i]).toLowerCase()
                ).join("|");

                if (header === "ptb text|ini|eol|quit|total") {
                    section = "blocks";
                    blockHeader = true;
                    continue;
                }

                if (header === "stage|#|ptb text|dtc code|unique errors") {
                    section = "dtc";
                    dtcHeader = true;
                    continue;
                }

                if (section === "blocks") {

                    if (first.toLowerCase() === "total") {
                        section = null;
                        continue;
                    }

                    if (!first) continue;

                    const counts = [cells[1], cells[2], cells[3]];

                    if (!counts.every(validCount)) {
                        warnings.push(
                            "Invalid block row: " + model + " " + first
                        );
                        continue;
                    }

                    stages.forEach((stage, index) => {
                        blocks.push({
                            model: model,
                            stage: stage,
                            block: first,
                            errors: counts[index]
                        });
                    });

                } else if (section === "dtc") {

                    if (!stages.includes(first)) continue;
                    if (!text(cells[2]) || !text(cells[3])) continue;
                    if (!validCount(cells[4])) continue;

                    top_errors.push({
                        model: model,
                        stage: first,
                        rank: cells[1],
                        block: text(cells[2]),
                        dtc: text(cells[3]),
                        errors: cells[4]
                    });
                }
            }

            if (!blockHeader) {
                warnings.push("Missing block header: " + model);
            }

            if (!dtcHeader) {
                warnings.push("Missing DTC header: " + model);
            }
        }

        return {
            document,
            models,
            blocks,
            top_errors,
            warnings
        };
    }

    return Object.freeze({
        getComparisonData
    });

})();
