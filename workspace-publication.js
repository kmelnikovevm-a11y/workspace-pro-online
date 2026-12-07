
"use strict";

const WorkspacePublication = (() => {

    const stages = ["INI", "EOL", "QUIT"];

    function validCount(value) {
        return typeof value === "number" &&
            Number.isSafeInteger(value) &&
            value >= 0;
    }

    function validDate(value) {
        const date = String(value ?? "").slice(0, 10);

        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return null;
        }

        const parsed = new Date(date + "T00:00:00Z");

        if (!Number.isFinite(parsed.getTime())) {
            return null;
        }

        return parsed.toISOString().slice(0, 10) === date
            ? date
            : null;
    }

    function sanitize(analytics) {

        const statistics = [];
        const daily = new Map();

        if (!Array.isArray(analytics.statistics) ||
            !Array.isArray(analytics.trend)) {
            throw new Error("Invalid analytics structure.");
        }

        for (const row of analytics.statistics) {

            const stage = String(
                row["\u042d\u0442\u0430\u043f"] ?? ""
            ).trim().toUpperCase();

            const rank = row["\u0420\u0430\u043d\u0433"];

            const count = row[
                "\u0423\u043d\u0438\u043a\u0430\u043b\u044c\u043d\u044b\u0435 \u043e\u0448\u0438\u0431\u043a\u0438"
            ];

            if (!stages.includes(stage) ||
                !validCount(rank) ||
                rank < 1 ||
                rank > 3 ||
                !validCount(count)) {
                throw new Error("Invalid statistics row.");
            }

            statistics.push({
                stage: stage,
                rank: rank,
                errors: count
            });
        }

        for (const row of analytics.trend) {

            const date = validDate(
                row["\u0414\u0430\u0442\u0430"]
            );

            const count = row[
                "\u041e\u0448\u0438\u0431\u043a\u0438 \u0437\u0430 \u0434\u0435\u043d\u044c"
            ];

            if (!date || !validCount(count)) {
                throw new Error("Invalid trend row.");
            }

            const total = (daily.get(date) ?? 0) + count;

            if (!validCount(total)) {
                throw new Error("Trend total overflow.");
            }

            daily.set(date, total);
        }

        const trend = Array.from(daily.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([date, errors]) => ({
                date: date,
                errors: errors
            }));

        if (!statistics.length && !trend.length) {
            throw new Error("No statistics available.");
        }

        return {
            schema_version: 1,
            prepared_at: new Date().toISOString(),
            statistics: statistics,
            trend: trend
        };
    }

    async function prepare(documentId) {

        const analytics =
            await WorkspaceEngine.getAnalytics(documentId);

        return sanitize(analytics);
    }

    return Object.freeze({
        prepare,
        sanitize
    });

})();




const WorkspaceStatisticsView = (() => {
    const stages = ["INI", "EOL", "QUIT"];
    function element(tag, text, parent) {

        const node = document.createElement(tag);

        if (text !== null) node.textContent = text;

        if (parent) parent.appendChild(node);

        return node;
    }

    function render(data, results, isPreview = false) {

        results.replaceChildren();

        const notice = element(
            "p",
            isPreview
                ? "\u041f\u0440\u0435\u0434\u043f\u0440\u043e\u0441\u043c\u043e\u0442\u0440: \u0434\u0430\u043d\u043d\u044b\u0435 \u043d\u0435 \u043e\u043f\u0443\u0431\u043b\u0438\u043a\u043e\u0432\u0430\u043d\u044b"
                : data.demo === true
                ? "\u0414\u0435\u043c\u043e\u043d\u0441\u0442\u0440\u0430\u0446\u0438\u043e\u043d\u043d\u044b\u0435 \u0434\u0430\u043d\u043d\u044b\u0435"
                : "\u041e\u043f\u0443\u0431\u043b\u0438\u043a\u043e\u0432\u0430\u043d\u043d\u044b\u0435 \u0434\u0430\u043d\u043d\u044b\u0435",
            results
        );

        notice.style.color = "#b45309";

        element(
            "p",
            "Подготовлено: " +
            new Date(data.prepared_at).toLocaleString("ru-RU"),
            results
        );


        const dates = data.trend.map(row => row.date).sort();

        const formatDate = value =>
            value.split("-").reverse().join(".");

        element(
            "p",
            dates.length
                ? "\u041f\u0435\u0440\u0438\u043e\u0434: " +
                  formatDate(dates[0]) + " - " +
                  formatDate(dates[dates.length - 1])
                : "\u041f\u0435\u0440\u0438\u043e\u0434: -",
            results
        );

        element(
            "p",
            "TOP: " + data.statistics.length +
            " | \u0414\u043d\u0435\u0439: " + dates.length,
            results
        );

        const cards = element("div", null, results);

        cards.style.cssText =
            "display:grid;grid-template-columns:" +
            "repeat(auto-fit,minmax(150px,1fr));gap:12px";

        for (const stage of stages) {

            const rows = data.statistics.filter(
                row => row.stage === stage && row.rank === 1
            );

            const card = element("div", null, cards);

            card.className = "card";

            element("h3", stage + " / TOP 1", card);

            const value = element(
                "h2",
                rows.length
                    ? String(Math.max(...rows.map(r => r.errors)))
                    : "-",
                card
            );

            value.style.color = "#2563eb";

            element("p", "Максимум TOP 1", card);
        }

        element("h3", "Статистика TOP ошибок", results);

        const filter = element("select", null, results);

        filter.style.cssText = "padding:10px;margin:10px 0";

        for (const stage of ["ALL", ...stages]) {
            const option = element("option", stage === "ALL" ? "Все" : stage, filter);
            option.value = stage;
        }

        const table = element("table", null, results);

        table.style.cssText =
            "width:100%;border-collapse:collapse";

        const head = element("thead", null, table);
        const header = element("tr", null, head);

        for (const name of ["Этап", "Ранг", "Уникальные ошибки"]) {
            const cell = element("th", name, header);
            cell.style.cssText =
                "padding:10px;background:#17243a;color:white";
        }

        const body = element("tbody", null, table);

        function renderTable() {

            body.replaceChildren();

            for (const row of data.statistics) {

                if (filter.value !== "ALL" &&
                    row.stage !== filter.value) continue;

                const tr = element("tr", null, body);

                for (const value of [
                    row.stage, row.rank, row.errors
                ]) {
                    const td = element("td", String(value), tr);

                    td.style.cssText =
                        "padding:10px;text-align:center;" +
                        "border-bottom:1px solid #e1e6ef";
                }
            }
        }

        filter.addEventListener("change", renderTable);

        renderTable();

        element("h3", "Динамика ошибок по дням", results);

        const trend = [...data.trend].sort(
            (a,b) => a.date.localeCompare(b.date)
        );

        if (!trend.length) {
            element("p", "Нет данных.", results);
            return;
        }

        const ns = "http://www.w3.org/2000/svg";

        const svg = document.createElementNS(ns, "svg");

        svg.setAttribute("viewBox", "0 0 900 280");
        svg.setAttribute("width", "100%");
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", "Динамика ошибок по дням");

        const max = trend.reduce(
            (m,row) => Math.max(m,row.errors), 1
        );

        function draw(tag, attrs, text) {

            const node = document.createElementNS(ns, tag);

            for (const [key,value] of Object.entries(attrs)) {
                node.setAttribute(key, String(value));
            }

            if (text !== undefined) node.textContent = text;

            svg.appendChild(node);

            return node;
        }

        for (let i = 0; i <= 4; i++) {

            const y = 20 + i * 50;

            draw("line", {
                x1: 65, y1: y, x2: 875, y2: y,
                stroke: "#dce4ef"
            });

            draw("text", {
                x: 60, y: y + 4,
                "text-anchor": "end",
                "font-size": 11,
                fill: "#69758a"
            }, String(Math.round(max * (1 - i / 4))));
        }

        const points = trend.map((row,i) => {

            const x = trend.length === 1
                ? 470
                : 65 + i * 810 / (trend.length - 1);

            const y = 220 - row.errors / max * 200;

            return {x, y, row};
        });

        draw("polyline", {
            points: points.map(p => p.x + "," + p.y).join(" "),
            fill: "none",
            stroke: "#2563eb",
            "stroke-width": 3
        });

        for (const p of points) {

            const circle = draw("circle", {
                cx: p.x, cy: p.y, r: 3,
                fill: "#2563eb"
            });

            const title = document.createElementNS(ns, "title");

            title.textContent =
                p.row.date + ": " + p.row.errors;

            circle.appendChild(title);
        }

        draw("text", {
            x: 65, y: 250,
            "font-size": 12,
            fill: "#69758a"
        }, trend[0].date);

        if (trend.length > 1) {
            draw("text", {
                x: 875, y: 250,
                "text-anchor": "end",
                "font-size": 12,
                fill: "#69758a"
            }, trend[trend.length - 1].date);
        }

        results.appendChild(svg);

        element(
            "p",
            "Дневные значения - сумма ошибок, а не число уникальных автомобилей.",
            results
        );
    }


    return Object.freeze({render});
})();


const WorkspacePublicationRouter = (() => {

    async function prepare(id) {

        const workbook =
            await WorkspaceEngine.readWorkbook(id);

        if (!Array.isArray(workbook.SheetNames)) {
            throw new Error("Invalid workbook structure");
        }

        const names = workbook.SheetNames.map(
            name => String(name).trim().toLowerCase()
        );

        const modelSheets = [
            "statistics cs145",
            "statistics cs133",
            "trend cs145",
            "trend cs133"
        ];

        const hasModelData = names.some(
            name => modelSheets.includes(name)
        );

        if (hasModelData) {

            const result =
                await WorkspacePublicationV2.prepare(id);

            const periodTop = WorkspacePeriodTop.prepare(workbook, result.trend);
            if (Object.keys(periodTop).length) result.period_top = periodTop;

            return WorkspacePublicationValidatorV2
                .validate(result);
        }

        return WorkspacePublication.prepare(id);
    }

    function render(data, parent, isPreview = false) {

        if (data.schema_version === 2) {

            WorkspacePublicationViewV2.render(
                WorkspacePublicationValidatorV2.validate(data),
                parent,
                isPreview
            );

            return;
        }

        if (data.schema_version === 1) {

            WorkspaceStatisticsView.render(
                data,
                parent,
                isPreview
            );

            return;
        }

        throw new Error("Unsupported publication format");
    }

    return Object.freeze({
        prepare,
        render
    });

})();

// PUBLICATION_UI_V1

(() => {

    const select = document.getElementById("publicationDocument");
    const status = document.getElementById("publicationStatus");
    const preview = document.getElementById("publicationPreview");
    const approved = document.getElementById("publicationApproved");
    const download = document.getElementById("publicationDownloadButton");
    const prepare = document.getElementById("publicationPrepareButton");

    const originalApproved = document.getElementById("publicationOriginalApproved");
    let snapshot = null;
    let snapshotId = null;
    let preparing = false;
    let publishing = false;
    let revision = 0;

    function reset() {
        revision++;
        snapshot = null;
        snapshotId = null;
        preparing = false;
        approved.checked = false;
        approved.disabled = true;
        if (originalApproved) {
            originalApproved.checked = false;
            originalApproved.disabled = true;
        }
        download.disabled = true;
        preview.replaceChildren();
        status.textContent = "";
    }

    function refreshDocuments() {

        const previous = select.value;
        const documents = WorkspaceEngine.listDocuments();

        const preserve = !!previous &&
            documents.some(item => item.id === previous);

        if (!preserve) reset();

        select.replaceChildren();

        for (const item of documents) {

            const option = document.createElement("option");

            option.value = item.id;
            option.textContent = item.original_name;

            select.appendChild(option);
        }

        if (documents.some(item => item.id === previous)) {
            select.value = previous;
        }

        prepare.disabled = preparing || !select.value;

        if (preserve && (snapshot || preparing)) {
            return;
        }

        status.textContent = documents.length
            ? "Документов: " + documents.length
            : "Загрузите Excel-файл.";
    }

    async function prepareStatistics() {

        reset();

        const current = revision;
        const id = select.value;

        if (!id) return;

        preparing = true;
        prepare.disabled = true;
        status.textContent = "Подготовка статистики...";

        try {

            const result = await WorkspacePublicationRouter.prepare(id);

            if (current !== revision) return;

            if (!WorkspaceEngine.listDocuments().some(
                item => item.id === id
            )) {
                throw new Error("Document was deleted.");
            }

            

            WorkspacePublicationRouter.render(result, preview, true);
            snapshot = result;
            snapshotId = id;
            approved.disabled = false;
            if (originalApproved) originalApproved.disabled = false;

            status.textContent =
                "Готово к проверке. Данные не опубликованы.";

        } catch (error) {

            if (current === revision) {
                status.textContent = error.message;
            }

        } finally {
            if (current === revision) {
                preparing = false;
                prepare.disabled = !select.value;
            }
        }
    }

    approved.addEventListener("change", () => {
        download.disabled =
            publishing ||
            !snapshot ||
            snapshotId !== select.value ||
            !approved.checked;
    });

    select.addEventListener("change", () => {
        reset();
        prepare.disabled = !select.value;
    });

    download.addEventListener("click", async () => {
        if (publishing || !snapshot ||
            snapshotId !== select.value ||
            !approved.checked) return;

        if (!WorkspaceEngine.listDocuments().some(
            item => item.id === select.value
        )) {
            reset();
            return;
        }

        const data = snapshot;
        const includeOriginal = originalApproved?.checked === true;
        publishing = true;
        if (originalApproved) originalApproved.disabled = true;
        download.disabled = true;

        try {
            if (!WorkspaceCloud.isLoggedIn()) {
                const email = prompt("Введите email администратора");
                if (!email) return;

                const dialog = document.createElement("dialog");
                const title = document.createElement("h3");
                title.id = "publicationLoginTitle";
                title.textContent = "Вход администратора";
                dialog.setAttribute("aria-labelledby", title.id);

                const input = document.createElement("input");
                input.id = "publicationAdminPassword";
                input.type = "password";
                input.autocomplete = "current-password";
                input.required = true;
                input.autofocus = true;

                const label = document.createElement("label");
                label.htmlFor = input.id;
                label.textContent = "Пароль администратора платформы";
                label.style.display = "block";

                const form = document.createElement("form");
                const submit = document.createElement("button");
                submit.type = "submit";
                submit.textContent = "Войти";

                const cancel = document.createElement("button");
                cancel.type = "button";
                cancel.textContent = "Отмена";

                // Handle the form locally; no browser form submission or navigation.
                form.addEventListener("submit", event => {
                    event.preventDefault();
                    if (input.value) dialog.close("login");
                });
                cancel.addEventListener("click", () => dialog.close("cancel"));

                form.append(label, input, submit, cancel);
                dialog.append(title, form);
                document.body.appendChild(dialog);

                const password = await new Promise(resolve => {
                    dialog.addEventListener("close", () => {
                        const value = dialog.returnValue === "login"
                            ? input.value : null;
                        input.value = "";
                        dialog.remove();
                        resolve(value);
                    }, {once: true});
                    dialog.showModal();
                    input.focus();
                });

                if (!password) return;
                status.textContent = "Проверка входа администратора...";
                await WorkspaceCloud.login(email, password);
            }

            if (snapshot !== data || !approved.checked) {
                throw new Error("Данные изменились. Повторите проверку.");
            }

            const file = includeOriginal ? WorkspaceEngine.getOriginalFile(snapshotId) : null;
            status.textContent = file ? "Публикуем статистику и исходный Excel..." : "Публикация в облако...";
            const visible = await WorkspaceCloud.publish(data, file);
            document.dispatchEvent(new CustomEvent("workspace-publication-confirmed", {
                detail: visible
            }));

            status.textContent = snapshot === data
                ? (file
                    ? "Опубликовано. Статистика и оригинал доступны без входа."
                    : "Опубликовано. Проверено: данные видны без входа в разделе «Общая статистика».")
                : "Предыдущий выбранный отчёт опубликован и доступен без входа.";

        } catch (error) {
            WorkspaceCloud.logout();
            status.textContent = error.message;
        } finally {
            publishing = false;
            if (originalApproved) originalApproved.disabled = !snapshot;
            download.disabled =
                !snapshot || !approved.checked ||
                snapshotId !== select.value;
        }
    });

    document.getElementById("publicationRefreshButton")
        .addEventListener("click", refreshDocuments);

    prepare.addEventListener("click", prepareStatistics);
    document.addEventListener("workspace-documents-changed", refreshDocuments);

    refreshDocuments();

})();



// SHARED_STATISTICS_UI_V1

(() => {

    const status = document.getElementById("sharedStatus");
    const results = document.getElementById("sharedResults");
    const refresh = document.getElementById("sharedRefreshButton");
    const share = document.getElementById("sharedShareControls");
    const copy = document.getElementById("sharedCopyLink");
    const link = document.getElementById("sharedLink");
    const copyStatus = document.getElementById("sharedCopyStatus");
    let loadRevision = 0;
    const originalButton = document.getElementById("sharedOriginalDownload");
    const originalStatus = document.getElementById("sharedOriginalStatus");
    let displayedOriginal = null;

    function setOriginal(publication) {
        displayedOriginal = publication && WorkspaceCloud.getOriginalInfo?.(publication) ? publication : null;
        if (originalButton) {
            originalButton.hidden = !displayedOriginal;
            originalButton.disabled = false;
        }
        if (originalStatus) originalStatus.textContent = "";
    }

    originalButton?.addEventListener("click", async () => {
        if (!displayedOriginal) return;
        const selected = displayedOriginal;
        originalButton.disabled = true;
        try {
            const link = await WorkspaceCloud.originalLink(selected);
            if (displayedOriginal !== selected) return;
            const anchor = document.createElement("a");
            anchor.href = link.href;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
        } catch {
            if (displayedOriginal === selected && originalStatus) {
                originalStatus.textContent = "Оригинал не скачался. Обновите статистику и повторите.";
            }
        } finally {
            if (displayedOriginal === selected) originalButton.disabled = false;
        }
    });

    const sharedUrl = new URL("./", location.href);
    sharedUrl.hash = "sharedStatistics";
    link.value = sharedUrl.href;

    copy.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(link.value);
            copyStatus.textContent = "Ссылка скопирована.";
        } catch {
            link.hidden = false;
            link.focus();
            link.select();
            copyStatus.textContent = "Скопируйте выделенную ссылку.";
        }
    });

    const stages = ["INI", "EOL", "QUIT"];

    function validCount(value) {
        return Number.isSafeInteger(value) && value >= 0;
    }

    function validDate(value) {
        if (typeof value !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

        const date = new Date(value + "T00:00:00Z");

        return Number.isFinite(date.getTime()) &&
            date.toISOString().slice(0, 10) === value;
    }

    function validate(data) {

        if (!data || data.schema_version !== 1 ||
            !Array.isArray(data.statistics) ||
            !Array.isArray(data.trend) ||
            typeof data.prepared_at !== "string" ||
            !Number.isFinite(Date.parse(data.prepared_at))) {
            throw new Error("Invalid statistics file.");
        }

        if (data.statistics.length > 10000 ||
            data.trend.length > 10000) {
            throw new Error("Statistics limit exceeded.");
        }

        for (const row of data.statistics) {
            if (!row ||
                !stages.includes(row.stage) ||
                ![1, 2, 3].includes(row.rank) ||
                !validCount(row.errors)) {
                throw new Error("Invalid TOP statistics.");
            }
        }

        const dates = new Set();

        for (const row of data.trend) {
            if (!row ||
                !validDate(row.date) ||
                !validCount(row.errors) ||
                dates.has(row.date)) {
                throw new Error("Invalid trend data.");
            }

            dates.add(row.date);
        }

        return data;
    }

    function renderReport(data) {
        WorkspacePublicationRouter.render(
            data?.schema_version === 2 ? data : validate(data),
            results
        );
    }

    function showLiveReport(publication) {
        if (!publication?.analytics) {
            throw new Error("Облачная публикация не содержит аналитики.");
        }
        renderReport(publication.analytics);
        const updated = new Date(publication.updated_at);
        status.textContent = Number.isFinite(updated.getTime())
            ? "Актуальные данные из облака. Опубликовано: " +
                updated.toLocaleString("ru-RU") + "."
            : "Актуальные данные из облака.";
        share.hidden = false;
        setOriginal(publication);
    }

    async function loadSharedStatistics() {
        const current = ++loadRevision;
        refresh.disabled = true;
        share.hidden = true;
        setOriginal(null);
        link.hidden = true;
        copyStatus.textContent = "";
        status.textContent = "Загрузка статистики...";
        results.replaceChildren();
        let cloudError = false;

        try {
            try {
                const publication = await WorkspaceCloud.load();
                if (current !== loadRevision) return;
                if (publication) {
                    showLiveReport(publication);
                    return;
                }
            } catch (error) {
                if (current !== loadRevision) return;
                cloudError = true;
                console.error("Не удалось прочитать облачную статистику:", error);
            }

            const response = await fetch("./published-statistics.json", {
                cache: "no-store",
                credentials: "omit",
                mode: "same-origin",
                redirect: "error"
            });
            if (current !== loadRevision) return;
            if (!response.ok) throw new Error("Архив статистики недоступен.");
            const text = await response.text();
            if (current !== loadRevision) return;
            if (text.length > 2000000) throw new Error("Архив статистики слишком большой.");
            renderReport(JSON.parse(text));
            status.textContent = cloudError
                ? "Не удалось получить облачную публикацию. Показан архивный отчёт."
                : "Актуальная публикация пока недоступна без входа. Показан архивный отчёт.";
        } catch (error) {
            if (current !== loadRevision) return;
            results.replaceChildren();
            status.textContent = "Нет доступной статистики. Excel для просмотра загружать не нужно. " +
                "Попросите администратора проверить публикацию.";
        } finally {
            if (current === loadRevision) refresh.disabled = false;
        }
    }

    document.addEventListener("workspace-publication-confirmed", event => {
        ++loadRevision;
        refresh.disabled = false;
        try {
            showLiveReport(event.detail);
        } catch (error) {
            console.error("Не удалось отобразить проверенную публикацию:", error);
            loadSharedStatistics();
        }
    });
    refresh.addEventListener("click", loadSharedStatistics);
    loadSharedStatistics();
})();
