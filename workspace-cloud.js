"use strict";

const WorkspaceCloud = (() => {
    const url = "https://isvnzsxrejkbzjqddagb.supabase.co";
    const key = "sb_publishable_JokwWJy1E5KRA0bTDYX6NA_Qgzx3cYG";

    let session = null;

    async function request(path, method = "GET", body, auth = false) {
        const headers = {
            "apikey": key,
            "Content-Type": "application/json"
        };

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

    async function publish(data) {
        await request(
            "/rest/v1/workspace_publications?on_conflict=id",
            "POST",
            {
                id: 1,
                title: "WORKSPACE PRO 2.0",
                analytics: data,
                updated_at: new Date().toISOString()
            },
            true
        );
    }

    async function load() {
        const rows = await request(
            "/rest/v1/workspace_publications?id=eq.1&select=analytics,updated_at"
        );

        return rows.length ? rows[0].analytics : null;
    }

    return Object.freeze({
        login,
        logout,
        isLoggedIn,
        publish,
        load
    });
})();
