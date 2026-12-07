"use strict";

const WorkspaceCloud = (() => {
    const url = "https://isvnzsxrejkbzjqddagb.supabase.co";
    const key = "sb_publishable_JokwWJy1E5KRA0bTDYX6NA_Qgzx3cYG";

    const bucket = "workspace-source-reports";
    const sourceMax = 50000000;
    const sourceTypes = {
        xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        xlsm: "application/vnd.ms-excel.sheet.macroenabled.12"
    };
    const sourcePath = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(xlsx|xlsm)$/;
    const publicationPath = "/rest/v1/workspace_publications?id=eq.1&select=analytics,updated_at";
    let session = null;

    function operationName(path, method) {
        if (path.startsWith("/auth/")) return "Вход администратора";
        if (path.startsWith("/rest/v1/workspace_admins")) return "Проверка прав администратора";
        if (path.startsWith("/storage/v1/object/sign/")) return "Получение ссылки на оригинал";
        if (path.startsWith("/storage/v1/object/")) return "Загрузка исходного Excel";
        if (method === "POST") return "Сохранение публикации";
        if (path.endsWith("select=original_file")) return "Проверка хранилища оригиналов";
        return "Чтение опубликованной статистики";
    }

    async function request(path, method = "GET", body, auth = false) {
        const headers = {"apikey": key};
        const multipart = typeof FormData !== "undefined" && body instanceof FormData;
        if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";

        if (auth) {
            if (!session) throw new Error("Administrator login required");
            headers.Authorization = "Bearer " + session.access_token;
        }

        if (method === "POST" && path.startsWith("/rest/")) {
            headers.Prefer = "resolution=merge-duplicates,return=minimal";
        }

        const controller = new AbortController();
        const seconds = multipart ? 120 : 25;
        const timer = setTimeout(() => controller.abort(), seconds * 1000);
        const operation = operationName(path, method);
        try {
            const response = await fetch(url + path, {
                method,
                headers,
                cache: "no-store",
                credentials: "omit",
                signal: controller.signal,
                body: body === undefined || multipart ? body : JSON.stringify(body)
            });
            const text = await response.text();

            if (!response.ok) {
                const error = new Error(operation + " — Supabase HTTP " + response.status + ": " + text);
                try { error.code = JSON.parse(text).code; } catch {}
                throw error;
            }

            return text ? JSON.parse(text) : null;
        } catch (error) {
            if (controller.signal.aborted) {
                const suffix = operation === "Сохранение публикации"
                    ? " Проверьте раздел «Общая статистика» перед повтором." : "";
                throw new Error(operation + ": сервер не ответил за " + seconds + " сек." + suffix);
            }
            if (error?.name === "TypeError") {
                throw new Error(operation + ": не удалось соединиться с Supabase.");
            }
            throw error;
        } finally {
            clearTimeout(timer);
        }
    }

    async function login(email, password) {
        session = null;

        session = await request(
            "/auth/v1/token?grant_type=password",
            "POST",
            { email, password }
        );

        try {
            const admins = await request(
                "/rest/v1/workspace_admins?select=user_id",
                "GET",
                undefined,
                true
            );

            if (!admins.some(a => a.user_id === session.user.id)) {
                throw new Error("Administrator access denied");
            }

            return true;
        } catch (error) {
            session = null;
            throw error;
        }
    }

    function logout() {
        session = null;
    }

    function isLoggedIn() {
        return !!session;
    }

    function missingOriginalColumn(error) {
        return ["42703", "PGRST204"].includes(error?.code) &&
            error.message.includes("original_file");
    }

    async function load() {
        // Older backends can keep serving statistics while the extra column is installed.
        let rows;
        try {
            rows = await request(publicationPath + ",original_file");
        } catch (error) {
            if (!missingOriginalColumn(error)) throw error;
            rows = await request(publicationPath);
        }
        if (!Array.isArray(rows)) {
            throw new Error("Сервис вернул неожиданный ответ при чтении публикации.");
        }
        return rows[0] ?? null;
    }

    function getOriginalInfo(publication) {
        const f = publication?.original_file;
        return f && Date.parse(f.for_updated_at) === Date.parse(publication?.updated_at) &&
            f.for_prepared_at === publication?.analytics?.prepared_at &&
            typeof f.path === "string" && sourcePath.test(f.path) &&
            typeof f.name === "string" && f.name.length <= 255 &&
            !/[\x00-\x1f\x7f/\\]/.test(f.name) && /\.(xlsx|xlsm)$/i.test(f.name) ? f : null;
    }

    async function originalLink(publication) {
        const source = getOriginalInfo(publication);
        if (!source) throw new Error("Оригинал для этой публикации недоступен.");
        const path = "/object/sign/" + bucket + "/" + source.path;
        const data = await request("/storage/v1" + path, "POST", {expiresIn: 120});
        if (typeof data?.signedURL !== "string" || !data.signedURL.startsWith(path + "?")) {
            throw new Error("Не удалось получить ссылку на исходный Excel.");
        }
        const target = new URL(url + "/storage/v1" + data.signedURL);
        if (target.origin !== url || target.pathname !== "/storage/v1" + path ||
            !target.searchParams.get("token")) {
            throw new Error("Не удалось получить ссылку на исходный Excel.");
        }
        target.searchParams.set("download", source.name);
        return target;
    }

    async function publish(data, original = null) {
        const updatedAt = new Date().toISOString();
        let originalInfo = null;
        if (original) {
            const extension = original.name?.split(".").pop().toLowerCase();
            if (!["xlsx","xlsm"].includes(extension) || original.name.length > 255 ||
                /[\x00-\x1f\x7f/\\]/.test(original.name) ||
                !original.size || original.size > sourceMax) {
                throw new Error("Разрешены исходные XLSX или XLSM размером до 50 МБ.");
            }
            try {
                await request("/rest/v1/workspace_publications?id=eq.1&select=original_file");
            } catch (error) {
                if (missingOriginalColumn(error)) {
                    throw new Error("Хранилище оригиналов ещё не настроено в Supabase.");
                }
                throw error;
            }
            const path = crypto.randomUUID() + "." + extension;
            const form = new FormData();
            form.append("cacheControl", "0");
            form.append("", original.slice(0, original.size, sourceTypes[extension]), path);
            await request("/storage/v1/object/" + bucket + "/" + path, "POST", form, true);
            originalInfo = {
                path, name: original.name, for_prepared_at: data.prepared_at,
                for_updated_at: updatedAt
            };
        }

        const row = {
            id: 1, title: "WORKSPACE PRO 2.0", analytics: data, updated_at: updatedAt,
            original_file: originalInfo
        };
        const target = "/rest/v1/workspace_publications?on_conflict=id";
        try {
            await request(target, "POST", row, true);
        } catch (error) {
            if (original || !missingOriginalColumn(error)) throw error;
            delete row.original_file;
            await request(target, "POST", row, true);
        }

        let visible;
        try {
            visible = await load();
        } catch {
            throw new Error(
                "Запись отправлена, но чтение без входа недоступно. " +
                "Ссылка для коллег пока не подтверждена."
            );
        }

        if (!visible?.analytics ||
            Date.parse(visible.updated_at) !== Date.parse(updatedAt) ||
            visible.analytics.prepared_at !== data.prepared_at) {
            throw new Error(
                "Запись отправлена, но новая статистика не видна без входа. " +
                "Проверьте доступ на чтение опубликованной статистики в Supabase."
            );
        }
        if (originalInfo) {
            if (getOriginalInfo(visible)?.path !== originalInfo.path) {
                throw new Error("Статистика опубликована, но оригинал не привязан к отчёту.");
            }
            try {
                await originalLink(visible);
            } catch {
                throw new Error("Статистика опубликована, но скачивание оригинала без входа пока не подтверждено.");
            }
        }
        return visible;
    }

    return Object.freeze({
        login,
        logout,
        isLoggedIn,
        publish,
        getOriginalInfo,
        originalLink,
        load
    });
})();
