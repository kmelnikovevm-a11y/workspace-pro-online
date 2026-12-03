"use strict";

const WorkspaceModelCharts = (() => {

    const ns = "http://www.w3.org/2000/svg";

    function svgElement(tag, attributes = {}) {

        const node = document.createElementNS(ns, tag);

        for (const [key, value] of Object.entries(attributes)) {
            node.setAttribute(key, String(value));
        }

        return node;
    }

    function label(svg, x, y, value, anchor = "middle") {

        const node = svgElement("text", {
            x, y,
            "text-anchor": anchor,
            "font-size": 12,
            fill: "#69758a"
        });

        node.textContent = value;
        svg.appendChild(node);
    }

    function renderChart(rows, parent, title) {

        if (!rows.length) return;

        const sorted = rows.slice().sort(
            (a, b) => a.date.localeCompare(b.date)
        );

        const container = document.createElement("div");

        container.style.cssText =
            "background:#fff;border:1px solid #dce3ed;" +
            "border-radius:12px;padding:18px;margin:18px 0";

        const heading = document.createElement("h3");
        heading.textContent = title;
        container.appendChild(heading);

        const legend = document.createElement("p");

        legend.textContent =
            "\u041e\u0448\u0438\u0431\u043a\u0438 \u0437\u0430 \u0434\u0435\u043d\u044c (blue) | " +
            "\u0421\u0440\u0435\u0434\u043d\u0435\u0435 \u0437\u0430 7 \u0434\u043d\u0435\u0439 (orange)";

        legend.style.color = "#69758a";
        container.appendChild(legend);

        const width = 960;
        const height = 320;

        const left = 60;
        const right = 30;
        const top = 25;
        const bottom = 45;

        const plotWidth = width - left - right;
        const plotHeight = height - top - bottom;

        const maximum = sorted.reduce(
            (max, row) => Math.max(
                max, row.errors, row.average
            ), 1
        );

        const maxY = Math.max(4, Math.ceil(maximum / 4) * 4);

        const time = date =>
            Date.parse(date + "T00:00:00Z");

        const first = time(sorted[0].date);
        const last = time(sorted[sorted.length - 1].date);

        const x = date => first === last
            ? left + plotWidth / 2
            : left + (time(date) - first) /
                (last - first) * plotWidth;

        const y = value =>
            top + plotHeight -
            value / maxY * plotHeight;

        const svg = svgElement("svg", {
            viewBox: "0 0 " + width + " " + height,
            width: "100%",
            role: "img",
            "aria-label": title
        });

        for (let i = 0; i <= 4; i++) {

            const value = maxY * i / 4;

            svg.appendChild(svgElement("line", {
                x1: left,
                x2: width - right,
                y1: y(value),
                y2: y(value),
                stroke: "#e1e6ef",
                "stroke-width": 1
            }));

            label(svg, left - 10, y(value) + 4,
                String(value), "end");
        }

        const series = [
            {key: "errors", color: "#3978db"},
            {key: "average", color: "#e49a43"}
        ];

        for (const item of series) {

            let segment = [];

            function drawSegment() {

                if (segment.length < 2) return;

                svg.appendChild(svgElement("polyline", {
                    points: segment.join(" "),
                    fill: "none",
                    stroke: item.color,
                    "stroke-width": 2.5,
                    "stroke-linejoin": "round",
                    "stroke-linecap": "round"
                }));
            }

            for (let i = 0; i < sorted.length; i++) {

                const row = sorted[i];

                if (i > 0 &&
                    time(row.date) -
                    time(sorted[i - 1].date) > 86400000) {

                    drawSegment();
                    segment = [];
                }

                segment.push(
                    x(row.date) + "," + y(row[item.key])
                );
            }

            drawSegment();

            for (const row of sorted) {

                const point = svgElement("circle", {
                    cx: x(row.date),
                    cy: y(row[item.key]),
                    r: 3,
                    fill: item.color
                });

                const tooltip = svgElement("title");

                tooltip.textContent =
                    row.date + " | " +
                    item.key + ": " +
                    row[item.key].toLocaleString("ru-RU", {
                        maximumFractionDigits: 2
                    });

                point.appendChild(tooltip);
                svg.appendChild(point);
            }
        }

        const tickCount = Math.min(6, sorted.length);

        for (let i = 0; i < tickCount; i++) {

            const index = tickCount === 1
                ? 0
                : Math.round(
                    i * (sorted.length - 1) /
                    (tickCount - 1)
                );

            const date = sorted[index].date;

            label(
                svg,
                x(date),
                height - 15,
                date.slice(8, 10) + "." + date.slice(5, 7)
            );
        }


        const valuePanel = document.createElement("div");

        valuePanel.style.cssText =
            "padding:12px;margin:12px 0;" +
            "background:#f3f5f9;border-radius:8px;" +
            "font-size:14px;line-height:1.8;" +
            "min-height:75px";

        const guide = svgElement("line", {
            y1: top,
            y2: height - bottom,
            stroke: "#69758a",
            "stroke-width": 1,
            "stroke-dasharray": "4 4",
            "pointer-events": "none"
        });

        svg.appendChild(guide);

        function showChartValues(row) {

            valuePanel.replaceChildren();

            const dateLabel = document.createElement("strong");

            dateLabel.textContent =
                row.date.split("-").reverse().join(".");

            valuePanel.appendChild(dateLabel);

            const daily = document.createElement("div");

            daily.style.color = "#3978db";

            daily.textContent =
                "\u041e\u0448\u0438\u0431\u043a\u0438 \u0437\u0430 \u0434\u0435\u043d\u044c: " +
                row.errors.toLocaleString("ru-RU");

            valuePanel.appendChild(daily);

            const average = document.createElement("div");

            average.style.color = "#e49a43";

            average.textContent =
                "\u0421\u0440\u0435\u0434\u043d\u0435\u0435 \u0437\u0430 7 \u0434\u043d\u0435\u0439: " +
                row.average.toLocaleString("ru-RU", {
                    maximumFractionDigits: 2
                });

            valuePanel.appendChild(average);

            guide.setAttribute("x1", x(row.date));
            guide.setAttribute("x2", x(row.date));
        }

        function updateChartPointer(event) {

            const matrix = svg.getScreenCTM();

            if (!matrix) return;

            const point = svg.createSVGPoint();

            point.x = event.clientX;
            point.y = event.clientY;

            const local = point.matrixTransform(
                matrix.inverse()
            );

            if (
                local.x < left ||
                local.x > width - right ||
                local.y < top ||
                local.y > height - bottom
            ) return;

            let nearest = sorted[0];

            for (const row of sorted) {

                if (
                    Math.abs(x(row.date) - local.x) <
                    Math.abs(x(nearest.date) - local.x)
                ) {
                    nearest = row;
                }
            }

            showChartValues(nearest);
        }

        svg.style.cursor = "crosshair";

        svg.addEventListener(
            "pointermove",
            updateChartPointer
        );

        svg.addEventListener(
            "pointerdown",
            updateChartPointer
        );

        container.appendChild(valuePanel);

        showChartValues(sorted[sorted.length - 1]);

        container.appendChild(svg);
        parent.appendChild(container);
    }

    function render(rows, parent) {

        const groups = new Map();

        for (const row of rows) {

            const key = JSON.stringify([
                row.model, row.category
            ]);

            if (!groups.has(key)) {
                groups.set(key, []);
            }

            groups.get(key).push(row);
        }

        for (const group of groups.values()) {

            const first = group[0];

            renderChart(
                group,
                parent,
                WorkspaceModelLabel(first.model) + " / " + first.category
            );
        }
    }

    return Object.freeze({render});

})();
