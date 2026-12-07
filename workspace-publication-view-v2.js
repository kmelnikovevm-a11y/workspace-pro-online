"use strict";

const WorkspacePublicationViewV2 = (() => {

    const models = ["CS145", "CS133"];
    const stages = ["INI", "EOL", "QUIT"];

    const colors = {
        INI: "#3978db",
        EOL: "#e49a43",
        QUIT: "#24965c"
    };

    function element(tag, value, parent) {

        const node = document.createElement(tag);

        if (value !== null) {
            node.textContent = String(value);
        }

        if (parent) {
            parent.appendChild(node);
        }

        return node;
    }

    function exportWorkbook(data, model, stage, from, to, topRows, trendRows, method, period) {
        const workbook = XLSX.utils.book_new();
        const allModels = model === "ALL";
        const modelText = allModels ? "Все модели" : WorkspaceModelLabel(model);
        const title = "WORKSPACE PRO · Общая статистика";
        const bookDate = date => Date.parse(date + "T00:00:00Z") / 86400000 + 25569;

        function addSheet(name, rows, widths, table = false) {
            const sheet = XLSX.utils.aoa_to_sheet(rows);
            sheet["!cols"] = widths.map(wch => ({wch}));
            if (table) sheet["!autofilter"] = {ref: sheet["!ref"]};
            XLSX.utils.book_append_sheet(workbook, sheet, name);
            return sheet;
        }

        addSheet("Параметры", [
            ["Отчёт", title],
            ["Модель", modelText],
            ["Этап для TOP 3", stage === "ALL" ? "Все этапы" : stage],
            ["Динамика с", from || "—"],
            ["Динамика по", to || "—"],
            ["Отчёт подготовлен (UTC)", new Date(data.prepared_at).toISOString()],
            ["Период для TOP 3", period],
            ["Метод расчёта TOP", method],
            ["Что показывает динамика", "Сумма по отчётным блокам, не число уникальных автомобилей."],
            ["Среднее за 7 дней", "Значение из опубликованного отчёта, без пересчёта по выбранным датам."]
        ], [31, 86]);

        addSheet("TOP 3", [
            ["Модель", "Этап", "Ранг", "Количество (" + method + ")"],
            ...topRows.map(row => [
                WorkspaceModelLabel(row.model), row.stage, row.rank, row.errors
            ])
        ], [16, 13, 12, 24], true);

        const trendSheet = addSheet("Динамика", [
            ["Модель", "Дата", "Ошибки за день", "Среднее за 7 дней"],
            ...trendRows.map(row => [
                WorkspaceModelLabel(row.model), bookDate(row.date), row.errors, row.average
            ])
        ], [16, 15, 20, 23], true);
        for (let i = 2; i <= trendRows.length + 1; i++) {
            trendSheet["B" + i].z = "yyyy-mm-dd";
            trendSheet["D" + i].z = "0.00";
        }

        const range = from && to ? "_" + from + "_" + to : "";
        const modelPart = allModels ? "Все_модели" : modelText.replace(/\s+/g, "_");
        XLSX.writeFile(workbook, "WORKSPACE_PRO_" + modelPart + range + ".xlsx", {
            bookType: "xlsx",
            compression: true
        });
    }

    function render(data, parent, isPreview = false) {

        parent.replaceChildren();

        const notice = element(
            "p",
            isPreview
                ? "\u041f\u0440\u0435\u0434\u0432\u0430\u0440\u0438\u0442\u0435\u043b\u044c\u043d\u044b\u0439 \u043f\u0440\u043e\u0441\u043c\u043e\u0442\u0440. \u0414\u0430\u043d\u043d\u044b\u0435 \u043d\u0435 \u043e\u043f\u0443\u0431\u043b\u0438\u043a\u043e\u0432\u0430\u043d\u044b."
                : "\u041e\u0431\u0449\u0430\u044f \u0441\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043a\u0430 \u043f\u043e \u043c\u043e\u0434\u0435\u043b\u044f\u043c.",
            parent
        );

        notice.style.color = "#69758a";

        if (data.demo === true) {

            const demo = element(
                "p",
                "\u0414\u0435\u043c\u043e\u043d\u0441\u0442\u0440\u0430\u0446\u0438\u043e\u043d\u043d\u044b\u0435 \u0434\u0430\u043d\u043d\u044b\u0435",
                parent
            );

            demo.style.fontWeight = "bold";
        }

        element(
            "p",
            "Отчёт подготовлен: " +
            new Date(data.prepared_at)
                .toLocaleString("ru-RU"),
            parent
        );

        const available = models.filter(name =>
            data.statistics.some(
                row => row.model === name
            ) ||
            data.trend.some(
                row => row.model === name
            )
        );

        const controls = element(
            "div", null, parent
        );

        controls.style.cssText =
            "display:flex;flex-wrap:wrap;" +
            "gap:12px;align-items:center;" +
            "margin:16px 0";

        function control(title, tag) {

            const label = element(
                "label", title, controls
            );

            label.style.cssText =
                "display:flex;flex-direction:column;" +
                "gap:5px;font-size:13px";

            const input = element(
                tag, null, label
            );

            input.style.cssText =
                "padding:10px;border:1px solid #dce3ed;" +
                "border-radius:8px";

            return input;
        }

        const model = control(
            "\u041c\u043e\u0434\u0435\u043b\u044c",
            "select"
        );

        model.add(new Option(
            "\u0412\u0441\u0435 \u043c\u043e\u0434\u0435\u043b\u0438",
            "ALL"
        ));

        for (const name of available) {
            model.add(new Option(WorkspaceModelLabel(name), name));
        }

        const from = control(
            "\u0414\u0430\u0442\u0430 \u0441",
            "input"
        );

        const to = control(
            "\u0414\u0430\u0442\u0430 \u043f\u043e",
            "input"
        );

        from.type = "date";
        to.type = "date";
        from.setAttribute("aria-label", "Динамика: дата с");
        to.setAttribute("aria-label", "Динамика: дата по");

        const mode = control("Расчёт TOP", "select");
        mode.setAttribute("aria-label", "Расчёт TOP");
        const modeLabels = {
            report: "TOP из исходного отчёта",
            first: "По первому тесту",
            events: "Точный TOP по журналу"
        };
        mode.add(new Option(modeLabels.report, "report"));
        for (const key of ["first", "events"]) {
            const option = new Option(modeLabels[key] + (data.period_top?.[key] ? "" : " (нет данных)"), key);
            option.disabled = !data.period_top?.[key];
            mode.add(option);
        }
        mode.value = data.period_top?.events ? "events" : data.period_top?.first ? "first" : "report";

        const apply = element("button", "Применить период", controls);
        apply.type = "button";
        const periodStatus = element("span", "", controls);
        periodStatus.setAttribute("role", "status");
        const currentPeriod = element("p", null, parent);
        let applied = {from: "", to: ""};

        const reset = element(
            "button",
            "\u0421\u0431\u0440\u043e\u0441\u0438\u0442\u044c",
            controls
        );

        reset.type = "button";

        const results = element(
            "div", null, parent
        );

        function modelRows() {

            return data.trend.filter(row =>
                model.value === "ALL" ||
                row.model === model.value
            );
        }

        function trendForDates() {
            return modelRows().filter(row =>
                (!applied.from || row.date >= applied.from) &&
                (!applied.to || row.date <= applied.to)
            );
        }

        function currentTop() {
            if (mode.value === "report") return data.statistics;
            return WorkspacePeriodTop.rowsFor(data.period_top[mode.value], applied.from, applied.to);
        }

        function displayedDay(day) {
            return day.split("-").reverse().join(".");
        }

        function topPeriod() {
            if (mode.value === "report") return "Весь исходный отчётный период. Фильтр дат на этот TOP не влияет.";
            return "С " + displayedDay(applied.from) + " по " + displayedDay(applied.to) + " включительно.";
        }

        if (!isPreview && data.demo !== true) {
            const download = element("button", "Скачать Excel", controls);
            download.type = "button";
            const exportStatus = element("span", "", controls);
            exportStatus.setAttribute("role", "status");

            download.addEventListener("click", () => {
                try {
                    const stage = results.querySelector('[aria-label="Фильтр этапов"]')?.value || "ALL";
                    const topRows = currentTop().filter(row =>
                        (model.value === "ALL" || row.model === model.value) &&
                        (stage === "ALL" || row.stage === stage)
                    );
                    const trendRows = trendForDates();

                    if (!trendRows.length && !topRows.length) {
                        exportStatus.textContent = "Нет данных для выгрузки с этими фильтрами.";
                        return;
                    }

                    exportWorkbook(data, model.value, stage, applied.from, applied.to, topRows, trendRows, modeLabels[mode.value], topPeriod());
                    exportStatus.textContent = "Файл Excel сформирован.";
                } catch (error) {
                    console.error("Не удалось выгрузить статистику:", error);
                    exportStatus.textContent = "Не удалось сформировать Excel. Обновите страницу и повторите.";
                }
            });
        }

        function updateDates(keepPeriod = false) {

            const dates = modelRows()
                .map(row => row.date)
                .sort();

            from.disabled = !dates.length;
            to.disabled = !dates.length;

            for (const input of [from, to]) {

                input.min = dates[0] || "";

                input.max =
                    dates[dates.length - 1] || "";
            }

            const a = keepPeriod && applied.from > from.min ? applied.from : from.min;
            const b = keepPeriod && applied.to && applied.to < to.max ? applied.to : to.max;
            applied = a <= b && dates.length ? {from: a, to: b} : {from: from.min, to: to.max};
            from.value = applied.from;
            to.value = applied.to;
            apply.disabled = !dates.length;
            periodStatus.textContent = "";
        }

        function update() {

            const oldStage = results.querySelector('[aria-label="Фильтр этапов"]')?.value;
            results.replaceChildren();
            currentPeriod.textContent = applied.from && applied.to
                ? "Применённый период: " + displayedDay(applied.from) + " – " + displayedDay(applied.to)
                : "В этой публикации нет дат для фильтра.";
            const topRows = currentTop();

            const selected = available.filter(name =>
                model.value === "ALL" ||
                model.value === name
            );

            element("h3", "TOP 1", results);

            element(
                "p",
                modeLabels[mode.value] + ". " + topPeriod(),
                results
            );

            if (mode.value === "first") {
                element("p", "Считаются строки NOK из DTC List по дате первого теста. Это не число уникальных срабатываний за период.", results);
            } else if (mode.value === "events") {
                element("p", "Повтор одной ошибки на одной машине в том же блоке и на том же этапе считается один раз за выбранный период.", results);
            } else if (!data.period_top) {
                element("p", "Эта публикация не содержит TOP по датам. Для пересчёта администратору нужно заново подготовить и опубликовать отчёт.", results);
            }

            for (const name of selected) {

                element("h3", WorkspaceModelLabel(name), results);

                const grid = element(
                    "div", null, results
                );

                grid.style.cssText =
                    "display:grid;gap:12px;" +
                    "grid-template-columns:" +
                    "repeat(auto-fit,minmax(120px,1fr));" +
                    "margin:12px 0 24px";

                for (const stage of stages) {

                    const record = topRows.find(
                        row => row.model === name &&
                               row.stage === stage &&
                               row.rank === 1
                    );

                    const card = element(
                        "div", null, grid
                    );

                    card.style.cssText =
                        "padding:18px;background:white;" +
                        "border:1px solid #dce3ed;" +
                        "border-radius:12px;" +
                        "border-left:4px solid " +
                        colors[stage];

                    const label = element(
                        "strong", stage, card
                    );

                    label.style.color = colors[stage];

                    const value = element(
                        "div",
                        record
                            ? record.errors.toLocaleString("ru-RU")
                            : "\u2014",
                        card
                    );

                    value.style.cssText =
                        "font-size:32px;font-weight:bold;" +
                        "margin-top:10px;color:" +
                        colors[stage];
                }
            }

            WorkspaceModelTables.render(
                topRows,
                results,
                model.value,
                {note: topPeriod(), countLabel: mode.value === "first" ? "Строки NOK" : "Уникальные ошибки"}
            );

            const stageControl = results.querySelector('[aria-label="Фильтр этапов"]');
            if (oldStage && stageControl) {
                stageControl.value = oldStage;
                stageControl.dispatchEvent(new Event("change"));
            }

            element(
                "h3",
                "\u0414\u0438\u043d\u0430\u043c\u0438\u043a\u0430 \u043e\u0448\u0438\u0431\u043e\u043a",
                results
            );

            const note = element(
                "p",
                "\u0421\u0443\u043c\u043c\u0430 \u043f\u043e\u043a\u0430\u0437\u0430\u0442\u0435\u043b\u0435\u0439 \u043f\u043e \u043e\u0442\u0447\u0435\u0442\u043d\u044b\u043c \u0431\u043b\u043e\u043a\u0430\u043c. " +
                "\u041d\u0435 \u043a\u043e\u043b\u0438\u0447\u0435\u0441\u0442\u0432\u043e \u0443\u043d\u0438\u043a\u0430\u043b\u044c\u043d\u044b\u0445 \u0430\u0432\u0442\u043e\u043c\u043e\u0431\u0438\u043b\u0435\u0439.",
                results
            );

            note.style.color = "#69758a";

            const rows = trendForDates().map(row => ({
                model: row.model,
                date: row.date,
                errors: row.errors,
                average: row.average,
                category: "TOTAL (reported blocks)"
            }));

            if (rows.length) {

                WorkspaceModelCharts.render(
                    rows,
                    results
                );

            } else {

                element(
                    "p",
                    "\u041d\u0435\u0442 \u0434\u0430\u043d\u043d\u044b\u0445 \u0437\u0430 \u0432\u044b\u0431\u0440\u0430\u043d\u043d\u044b\u0439 \u043f\u0435\u0440\u0438\u043e\u0434",
                    results
                );
            }
        }

        function applyDates() {
            if (!from.value || !to.value || !from.validity.valid ||
                !to.validity.valid || from.value > to.value) {
                periodStatus.textContent = "Укажи даты в пределах отчёта. Начальная дата должна быть не позже конечной.";
                return;
            }
            applied = {from: from.value, to: to.value};
            periodStatus.textContent = "";
            update();
        }

        model.addEventListener("change", () => {
            updateDates(true);
            update();
        });
        mode.addEventListener("change", update);
        apply.addEventListener("click", applyDates);
        for (const input of [from, to]) {
            input.addEventListener("input", () => {
                periodStatus.textContent = "Чтобы обновить данные, нажми «Применить период».";
            });
        }

        reset.addEventListener("click", () => {
            model.value = "ALL";
            updateDates();
            update();
        });

        updateDates();
        update();
    }

    return Object.freeze({render});

})();
