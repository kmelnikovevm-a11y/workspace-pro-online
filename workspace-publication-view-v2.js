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

        function updateDates() {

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

            from.value = from.min;
            to.value = to.max;
        }

        function update() {

            results.replaceChildren();

            const selected = available.filter(name =>
                model.value === "ALL" ||
                model.value === name
            );

            element("h3", "TOP 1", results);

            element(
                "p",
                "\u0417\u0430 \u0432\u0435\u0441\u044c \u043e\u0442\u0447\u0435\u0442\u043d\u044b\u0439 \u043f\u0435\u0440\u0438\u043e\u0434",
                results
            );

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

                    const record = data.statistics.find(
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
                data.statistics,
                results,
                model.value
            );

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

            const rows = modelRows().filter(row =>
                (!from.value || row.date >= from.value) &&
                (!to.value || row.date <= to.value)
            ).map(row => ({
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

        function correctDates(changed) {

            for (const input of [from, to]) {

                if (!input.min) continue;

                if (!input.value) {

                    input.value = input === from
                        ? input.min
                        : input.max;
                }

                if (input.value < input.min) {
                    input.value = input.min;
                }

                if (input.value > input.max) {
                    input.value = input.max;
                }
            }

            if (from.value > to.value) {

                if (changed === from) {
                    to.value = from.value;
                } else {
                    from.value = to.value;
                }
            }

            update();
        }

        model.addEventListener("change", () => {
            updateDates();
            update();
        });

        from.addEventListener("change", () => {
            correctDates(from);
        });

        to.addEventListener("change", () => {
            correctDates(to);
        });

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
