"use strict";

const WorkspaceModelTables = (() => {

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

    function render(records, parent, selectedModel, options = {}) {

        const section = element("section", null, parent);

        section.style.cssText =
            "background:#fff;border:1px solid #dce3ed;" +
            "border-radius:12px;padding:18px;margin:18px 0";

        element("h3", "TOP 3", section);

        const note = element(
            "p",
            options.note ?? "\u0423\u043d\u0438\u043a\u0430\u043b\u044c\u043d\u044b\u0435 \u043e\u0448\u0438\u0431\u043a\u0438 \u0437\u0430 \u0432\u0435\u0441\u044c \u043e\u0442\u0447\u0435\u0442\u043d\u044b\u0439 \u043f\u0435\u0440\u0438\u043e\u0434.",
            section
        );

        note.style.color = "#69758a";

        const filter = element("select", null, section);

        filter.add(new Option(
            "\u0412\u0441\u0435 \u044d\u0442\u0430\u043f\u044b",
            "ALL"
        ));

        for (const stage of stages) {
            filter.add(new Option(stage, stage));
        }

        filter.setAttribute(
            "aria-label",
            "\u0424\u0438\u043b\u044c\u0442\u0440 \u044d\u0442\u0430\u043f\u043e\u0432"
        );

        filter.style.cssText =
            "padding:10px;margin:8px 0 16px;" +
            "border:1px solid #dce3ed;border-radius:8px";

        const content = element("div", null, section);

        function update() {

            content.replaceChildren();

            const models = ["CS145", "CS133"].filter(
                name => selectedModel === "ALL" ||
                        selectedModel === name
            );

            for (const model of models) {

                const rows = records.filter(row =>
                    row.model === model &&
                    (filter.value === "ALL" ||
                     row.stage === filter.value)
                ).sort((a, b) =>
                    stages.indexOf(a.stage) -
                    stages.indexOf(b.stage) ||
                    a.rank - b.rank
                );

                element("h3", WorkspaceModelLabel(model), content);

                if (!rows.length) {

                    element(
                        "p",
                        "\u041d\u0435\u0442 \u0434\u0430\u043d\u043d\u044b\u0445",
                        content
                    );

                    continue;
                }

                const wrapper = element("div", null, content);
                wrapper.style.overflowX = "auto";

                const table = element("table", null, wrapper);

                table.style.cssText =
                    "width:100%;border-collapse:collapse;" +
                    "margin-bottom:20px";

                const head = element("thead", null, table);
                const header = element("tr", null, head);

                const headers = [
                    "\u042d\u0442\u0430\u043f",
                    "\u0420\u0430\u043d\u0433",
                    options.countLabel ?? "\u0423\u043d\u0438\u043a\u0430\u043b\u044c\u043d\u044b\u0435 \u043e\u0448\u0438\u0431\u043a\u0438"
                ];

                for (const name of headers) {

                    const th = element("th", name, header);

                    th.style.cssText =
                        "padding:12px;background:#17243a;" +
                        "color:white;text-align:left";
                }

                const body = element("tbody", null, table);

                const maximum = rows.reduce(
                    (max, row) => Math.max(max, row.errors),
                    1
                );

                for (const row of rows) {

                    const tr = element("tr", null, body);

                    const stageCell = element(
                        "td", row.stage, tr
                    );

                    stageCell.style.color =
                        colors[row.stage];

                    stageCell.style.fontWeight = "bold";

                    const rankCell = element(
                        "td", "TOP " + row.rank, tr
                    );

                    const countCell = element(
                        "td", null, tr
                    );

                    const value = element(
                        "strong",
                        row.errors.toLocaleString("ru-RU"),
                        countCell
                    );

                    value.style.color = colors[row.stage];

                    const track = element(
                        "div", null, countCell
                    );

                    track.style.cssText =
                        "height:7px;background:#e8edf4;" +
                        "border-radius:5px;margin-top:6px";

                    const bar = element(
                        "div", null, track
                    );

                    bar.style.cssText =
                        "height:7px;border-radius:5px;" +
                        "background:" + colors[row.stage] +
                        ";width:" +
                        (row.errors / maximum * 100) + "%";

                    for (const cell of [
                        stageCell, rankCell, countCell
                    ]) {
                        cell.style.padding = "12px";
                        cell.style.borderBottom =
                            "1px solid #e1e6ef";
                    }
                }

                const summary = element(
                    "p",
                    "\u0417\u0430\u043f\u0438\u0441\u0435\u0439: " +
                    rows.length,
                    content
                );

                summary.style.color = "#69758a";
            }
        }

        filter.addEventListener("change", update);

        update();
    }

    return Object.freeze({render});

})();
