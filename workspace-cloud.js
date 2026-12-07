"use strict";

const WorkspaceCloud = (() => {
    const url = "https://isvnzsxrejkbzjqddagb.supabase.co";
    const key = "sb_publishable_JokwWJy1E5KRA0bTDYX6NA_Qgzx3cYG";

    let session = null;

    async function request(path, method = "GET", body, auth = false) {
        const headers = {
            "apikey": key
        };
        if (body !== undefined) headers["Content-Type"] = "application/json";

        if (auth) {
            if (!session) throw new Error("Administrator login required");
            headers.Authorization = "Bearer " + session.access_token;
        }

        if (method === "POST" && path.startsWith("/rest/")) {
            headers.Prefer = "resolution=merge-duplicates,return=minimal";
        }

        const response = await fetch(url + path, {
            method,
            headers,
            cache: "no-store",
            credentials: "omit",
            body: body === undefined ? undefined : JSON.stringify(body)
        });

        const text = await response.text();

        if (!response.ok) {
            throw new Error("Supabase HTTP " + response.status + ": " + text);
        }

        return text ? JSON.parse(text) : null;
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

    async function load() {
        // Use the same anonymous read for the dashboard and the post-publish check.
        const rows = await request(
            "/rest/v1/workspace_publications?id=eq.1&select=analytics,updated_at"
        );
        if (!Array.isArray(rows)) {
            throw new Error("Сервис вернул неожиданный ответ при чтении публикации.");
        }
        return rows[0] ?? null;
    }

    async function publish(data) {
        const updatedAt = new Date().toISOString();
        await request(
            "/rest/v1/workspace_publications?on_conflict=id",
            "POST",
            {
                id: 1,
                title: "WORKSPACE PRO 2.0",
                analytics: data,
                updated_at: updatedAt
            },
            true
        );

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
        return visible;
    }

    return Object.freeze({
        login,
        logout,
        isLoggedIn,
        publish,
        load
    });
})();
