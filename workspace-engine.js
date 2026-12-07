"use strict";

const WorkspaceEngine = (() => {

    const documents = new Map();
    const exports = new Map();

    const MAX_STORAGE = 1024 * 1024 * 1024;
    const MAX_FILE = 100 * 1024 * 1024;

    function storageSize() {
        let total = 0;

        for (const item of documents.values()) {
            total += item.file.size;
        }

        return total;
    }

    async function addDocument(file) {

        if (!file || !/\.(xlsx|xlsm)$/i.test(file.name)) {
            throw new Error("Unsupported Excel format.");
        }

        if (file.size > MAX_FILE) {
            throw new Error("File exceeds 100 MB.");
        }

        if (storageSize() + file.size > MAX_STORAGE) {
            throw new Error("Storage limit exceeded.");
        }

        const buffer = await file.arrayBuffer();

        const workbook = XLSX.read(buffer, {
            type: "array",
            cellDates: false,
            cellHTML: false
        });

        const id = crypto.randomUUID();

        const metadata = {
            id: id,
            original_name: file.name,
            file_size: file.size,
            uploaded_at: new Date().toISOString(),
            sheet_count: workbook.SheetNames.length
        };

        documents.set(id, {
            file: file,
            metadata: metadata
        });

        return metadata;
    }

    function listDocuments() {
        return Array.from(documents.values())
            .map(item => item.metadata)
            .sort((a,b) => b.uploaded_at.localeCompare(a.uploaded_at));
    }

    async function readWorkbook(id) {

        const item = documents.get(id);

        if (!item) {
            throw new Error("Document not found.");
        }

        return XLSX.read(await item.file.arrayBuffer(), {
            type: "array",
            cellDates: false,
            cellHTML: false
        });
    }


    function readSheet(workbook, name) {

        const sheet = workbook.Sheets[name];

        if (!sheet) return [];

        const date1904 =
            !!workbook.Workbook?.WBProps?.date1904;

        function normalizeValue(key, value) {

            const column = key.trim();

            if (
                column !== "\u0414\u0430\u0442\u0430" ||
                typeof value !== "number"
            ) {
                return value;
            }

            const date = XLSX.SSF.parse_date_code(
                value,
                {date1904: date1904}
            );

            if (!date) {
                throw new Error("Invalid Excel date.");
            }

            const result = [
                String(date.y).padStart(4, "0"),
                String(date.m).padStart(2, "0"),
                String(date.d).padStart(2, "0")
            ].join("-");

            const check = new Date(result + "T00:00:00Z");

            if (
                !Number.isFinite(check.getTime()) ||
                check.toISOString().slice(0, 10) !== result
            ) {
                throw new Error("Invalid calendar date.");
            }

            return result;
        }

        return XLSX.utils.sheet_to_json(sheet, {
            defval: null,
            raw: true
        }).map(row => Object.fromEntries(
            Object.entries(row).map(([key, value]) => [
                key.trim(),
                normalizeValue(key, value)
            ])
        ));
    }

    async function getAnalytics(id) {

        const item = documents.get(id);

        if (!item) {
            throw new Error("Document not found.");
        }

        const workbook = await readWorkbook(id);

        return {
            document: item.metadata,
            statistics: readSheet(workbook, "WP Statistics"),
            trend: readSheet(workbook, "WP Trend")
        };
    }


    async function createOriginalExport(id) {

        const item = documents.get(id);

        if (!item) {
            throw new Error("Document not found.");
        }

        const exportId = crypto.randomUUID();
        const now = new Date().toISOString();

        const metadata = {
            id: exportId,
            document_id: id,
            report_type: "original_excel",
            file_format: item.file.name.split(".").pop().toLowerCase(),
            original_name: "WP_" + item.file.name,
            file_size: item.file.size,
            created_at: now,
            completed_at: now,
            status: "completed"
        };

        exports.set(exportId, {
            metadata: metadata,
            url: URL.createObjectURL(item.file)
        });

        return metadata;
    }

    function listExports() {
        return Array.from(exports.values())
            .map(item => item.metadata)
            .sort((a,b) => b.created_at.localeCompare(a.created_at));
    }

    function getExportUrl(id) {

        const item = exports.get(id);

        if (!item) {
            throw new Error("Export not found.");
        }

        return item.url;
    }

    function deleteExport(id) {

        const item = exports.get(id);

        if (!item) return false;

        URL.revokeObjectURL(item.url);

        return exports.delete(id);
    }

    function deleteDocument(id) {

        if (!documents.has(id)) return false;

        for (const [exportId, item] of exports.entries()) {
            if (item.metadata.document_id === id) {
                deleteExport(exportId);
            }
        }

        return documents.delete(id);
    }

    function getOriginalFile(id) {
        const item = documents.get(id);
        if (!item) throw new Error("Исходный файл больше не загружен.");
        return item.file;
    }

    return Object.freeze({
        getOriginalFile,
        addDocument,
        listDocuments,
        readWorkbook,
        readSheet,
        getAnalytics,
        deleteDocument,
        storageSize,
        createOriginalExport,
        listExports,
        getExportUrl,
        deleteExport
    });

})();
