(() => {
    "use strict";

    const byId = id => document.getElementById(id);

    const select = byId("modelDocument");
    const analyze = byId("modelAnalyzeButton");
    const model = byId("modelFilter");
    const category = byId("modelCategory");
    const from = byId("modelFrom");
    const to = byId("modelTo");
    const reset = byId("modelResetButton");
    const status = byId("modelStatus");
    const results = byId("modelResults");

    const controls = [model, category, from, to, reset];

    let data = null;
    let revision = 0;

    function clearResults() {
        revision++;
        data = null;
        results.replaceChildren();
        status.textContent = "";
        controls.forEach(item => item.disabled = true);
        model.value = "ALL";
        category.replaceChildren();
        from.value = "";
        to.value = "";
    }

    function refreshDocuments() {

        clearResults();

        const previous = select.value;
        const documents = WorkspaceEngine.listDocuments();

        select.replaceChildren();

        for (const item of documents) {
            select.add(new Option(item.original_name, item.id));
        }

        if (documents.some(item => item.id === previous)) {
            select.value = previous;
        }

        analyze.disabled = !select.value;

        status.textContent = documents.length
            ? "\u0414\u043e\u043a\u0443\u043c\u0435\u043d\u0442\u043e\u0432: " + documents.length
            : "\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u0435 Excel.";
    }

    function modelRows() {
        return data.trend.filter(row =>
            model.value === "ALL" ||
            row.model === model.value
        );
    }

    function categoryRows() {
        return modelRows().filter(row =>
            !category.value ||
            row.category === category.value
        );
    }

    function updateDates() {

        const dates = categoryRows()
            .map(row => row.date)
            .sort();

        from.disabled = !dates.length;
        to.disabled = !dates.length;

        if (!dates.length) {
            from.value = "";
            to.value = "";
            return;
        }

        const first = dates[0];
        const last = dates[dates.length - 1];

        for (const input of [from, to]) {
            input.min = first;
            input.max = last;
        }

        from.value = first;
        to.value = last;
    }

    function updateCategories() {

        category.replaceChildren();

        category.add(new Option(
            "\u0412\u0441\u0435 \u0431\u043b\u043e\u043a\u0438", ""
        ));

        const names = [...new Set(
            modelRows().map(row => row.category)
        )].sort();

        for (const name of names) {
            category.add(new Option(name, name));
        }

        category.disabled = !names.length;

        updateDates();
    }

    function filteredTrend() {
        return categoryRows().filter(row =>
            (!from.value || row.date >= from.value) &&
            (!to.value || row.date <= to.value)
        );
    }


    function renderModelKpi() {

        const heading = document.createElement("h3");
        heading.textContent = "TOP 1";
        results.appendChild(heading);

        const note = document.createElement("p");

        note.textContent =
            "\u0423\u043d\u0438\u043a\u0430\u043b\u044c\u043d\u044b\u0435 \u043e\u0448\u0438\u0431\u043a\u0438 \u0437\u0430 \u0432\u0435\u0441\u044c \u043e\u0442\u0447\u0435\u0442\u043d\u044b\u0439 \u043f\u0435\u0440\u0438\u043e\u0434.";

        note.style.color = "#69758a";
        results.appendChild(note);

        const models = ["CS145", "CS133"].filter(name =>
            data.models.includes(name) &&
            (model.value === "ALL" || model.value === name)
        );

        const stages = [
            {name: "INI", color: "#3978db"},
            {name: "EOL", color: "#e49a43"},
            {name: "QUIT", color: "#24965c"}
        ];

        for (const name of models) {

            const title = document.createElement("h3");
            title.textContent = WorkspaceModelLabel(name);
            results.appendChild(title);

            const grid = document.createElement("div");

            grid.style.cssText =
                "display:grid;" +
                "grid-template-columns:repeat(auto-fit,minmax(140px,1fr));" +
                "gap:12px;margin:12px 0 24px";

            for (const stage of stages) {

                const records = data.statistics.filter(row =>
                    row.model === name &&
                    row.stage === stage.name &&
                    row.rank === 1
                );

                const card = document.createElement("div");

                card.style.cssText =
                    "background:#fff;border:1px solid #dce3ed;" +
                    "border-radius:12px;padding:18px;" +
                    "border-left:4px solid " + stage.color;

                const label = document.createElement("div");
                label.textContent = stage.name;
                label.style.color = stage.color;
                label.style.fontWeight = "bold";

                const value = document.createElement("div");

                value.textContent = records.length === 1
                    ? records[0].errors.toLocaleString("ru-RU")
                    : "\u2014";

                value.style.cssText =
                    "font-size:32px;font-weight:bold;" +
                    "margin:12px 0;color:" + stage.color;

                const caption = document.createElement("div");

                caption.textContent = records.length === 1
                    ? "TOP 1"
                    : records.length > 1
                        ? "Duplicate TOP 1"
                        : "No data";

                caption.style.color = "#69758a";

                card.append(label, value, caption);
                grid.appendChild(card);
            }

            results.appendChild(grid);
        }
    }

    function render() {

        if (!data) return;

        const rows = filteredTrend();

        const dates = new Set(
            rows.map(row => row.date)
        );

        results.replaceChildren();

        const info = document.createElement("p");

        info.textContent =
            "\u0417\u0430\u043f\u0438\u0441\u0435\u0439: " +
            rows.length +
            " | \u0414\u043d\u0435\u0439: " +
            dates.size;

        results.appendChild(info);
        renderModelKpi();

        WorkspaceModelTables.render(
            data.statistics,
            results,
            model.value
        );



        const chartTitle = document.createElement("h3");

        chartTitle.textContent =
            "\u0414\u0438\u043d\u0430\u043c\u0438\u043a\u0430 \u043e\u0448\u0438\u0431\u043e\u043a";

        results.appendChild(chartTitle);

        const chartNote = document.createElement("p");

        chartNote.textContent =
            "\u0414\u0430\u043d\u043d\u044b\u0435 \u043f\u043e \u0431\u043b\u043e\u043a\u0430\u043c \u0438\u0437 \u043b\u0438\u0441\u0442\u043e\u0432 Trend. " +
            "\u0421\u0440\u0435\u0434\u043d\u0435\u0435 \u0437\u0430 7 \u0434\u043d\u0435\u0439 \u0432\u0437\u044f\u0442\u043e \u0438\u0437 Excel.";

        chartNote.style.color = "#69758a";

        results.appendChild(chartNote);

        if (rows.length) {

            WorkspaceModelCharts.render(rows, results);

        } else {

            const empty = document.createElement("p");

            empty.textContent =
                "\u041d\u0435\u0442 \u0434\u0430\u043d\u043d\u044b\u0445 \u0437\u0430 \u0432\u044b\u0431\u0440\u0430\u043d\u043d\u044b\u0439 \u043f\u0435\u0440\u0438\u043e\u0434.";

            results.appendChild(empty);
        }

    }

    function correctDates(changed) {

        if (!data || !from.min || !to.max) return;

        for (const input of [from, to]) {

            if (!input.value) {
                input.value = input === from
                    ? input.min : input.max;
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

        render();
    }

    async function openAnalytics() {

        clearResults();

        const current = revision;
        const id = select.value;

        if (!id) return;

        analyze.disabled = true;

        status.textContent =
            "\u0417\u0430\u0433\u0440\u0443\u0437\u043a\u0430...";

        try {

            const result =
                await WorkspaceModels.getModelAnalytics(id);

            if (current !== revision) return;

            if (!WorkspaceEngine.listDocuments().some(
                item => item.id === id
            )) return;

            if (!result.trend.length &&
                !result.statistics.length) {
                throw new Error(
                    "No model-specific data found."
                );
            }

            data = result;

            controls.forEach(item =>
                item.disabled = false
            );

            model.value = "ALL";

            updateCategories();

            status.textContent =
                "\u0410\u043d\u0430\u043b\u0438\u0442\u0438\u043a\u0430 \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043d\u0430";

            render();

        } catch (error) {

            if (current === revision) {
                status.textContent = error.message;
            }

        } finally {

            if (current === revision) {
                analyze.disabled = !select.value;
            }
        }
    }

    select.addEventListener("change", () => {
        clearResults();
        analyze.disabled = !select.value;
    });

    analyze.addEventListener("click", openAnalytics);

    model.addEventListener("change", () => {
        updateCategories();
        render();
    });

    category.addEventListener("change", () => {
        updateDates();
        render();
    });

    from.addEventListener("change", () => {
        correctDates(from);
    });

    to.addEventListener("change", () => {
        correctDates(to);
    });

    reset.addEventListener("click", () => {
        if (!data) return;
        model.value = "ALL";
        updateCategories();
        render();
    });

    document.addEventListener(
        "workspace-documents-changed",
        refreshDocuments
    );

    refreshDocuments();

})();
