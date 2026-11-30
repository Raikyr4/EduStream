#pragma once
#include "streaming.hpp"

namespace edu {
class Transmitters {
    Database &db_;
    Lessons &lessons_;

    static void teacher(const json &user) {
        if (user["role"] != "teacher")
            throw ApiError(403, "Apenas professores podem vincular um transmissor.");
    }

  public:
    Transmitters(Database &db, Lessons &lessons) : db_(db), lessons_(lessons) {}

    json enroll(const json &body) {
        auto name = field(body, "name", 1, 80);
        auto code = randomToken().substr(0, 10), token = randomToken();
        db_.query("DELETE FROM edustream.transmitters WHERE teacher_id IS NULL AND pairing_expires_at<=now()");
        db_.query("INSERT INTO edustream.transmitters(token_hash,pairing_code,name) "
                  "VALUES(encode(digest($1,'sha256'),'hex'),$2,$3)", {token, code, name});
        return {{"token", token}, {"code", code}};
    }

    json claim(const json &user, const json &body) {
        teacher(user);
        auto code = field(body, "code", 10, 10);
        std::transform(code.begin(), code.end(), code.begin(), [](unsigned char c) { return std::tolower(c); });
        auto rows = db_.query("UPDATE edustream.transmitters SET teacher_id=$1::bigint,pairing_code=NULL "
                              "WHERE pairing_code=$2 AND teacher_id IS NULL AND pairing_expires_at>now() "
                              "RETURNING id,name", {user["id"], code});
        if (rows.empty())
            throw ApiError(404, "Código inválido, expirado ou já utilizado.");
        return rows[0];
    }

    json device(const std::string &authorization) {
        if (authorization.size() != 71 || authorization.compare(0, 7, "Bearer ") != 0)
            throw ApiError(401, "Vincule este transmissor novamente.");
        auto rows = db_.query("SELECT t.id AS device_id,t.teacher_id AS id,u.role,u.name FROM edustream.transmitters t "
                              "LEFT JOIN edustream.users u ON u.id=t.teacher_id "
                              "WHERE t.token_hash=encode(digest($1,'sha256'),'hex') AND "
                              "(t.teacher_id IS NOT NULL OR t.pairing_expires_at>now())",
                              {authorization.substr(7)});
        if (rows.empty())
            throw ApiError(401, "Vínculo expirado ou revogado.");
        return rows[0];
    }

    json list(const json &user) {
        teacher(user);
        auto rows = db_.query("SELECT id,name,report::text,(last_seen>now()-interval '12 seconds') AS online,"
                              "(command IS NOT NULL AND command_expires_at>now()) AS pending "
                              "FROM edustream.transmitters WHERE teacher_id=$1::bigint ORDER BY id",
                              {user["id"]});
        for (auto &row : rows) {
            row["report"] = json::parse(row["report"].get<std::string>());
            row["online"] = row["online"] == "t";
            row["pending"] = row["pending"] == "t";
        }
        return rows;
    }

    void revoke(const json &user, const std::string &id) {
        teacher(user);
        db_.query("DELETE FROM edustream.transmitters WHERE teacher_id=$1::bigint AND id=$2::bigint",
                  {user["id"], id});
    }

    void unlink(const json &device) {
        db_.query("DELETE FROM edustream.transmitters WHERE id=$1::bigint", {device["device_id"]});
    }

    json enqueue(const json &user, const std::string &id, const json &body) {
        teacher(user);
        auto action = field(body, "action", 4, 7);
        if (action != "start" && action != "stop" && action != "refresh")
            throw ApiError(400, "Ação inválida.");
        auto lesson = field(body, "lesson_id", 1, 18);
        if (lesson.find_first_not_of("0123456789") != std::string::npos)
            throw ApiError(400, "Aula inválida.");
        auto room = lessons_.get(lesson);
        lessons_.own(room, user);
        if (action == "start" && room["status"] != "ready" && room["status"] != "failed")
            throw ApiError(409, "A aula não está pronta para iniciar.");
        json command = {{"id", randomToken()}, {"action", action}, {"lesson_id", lesson}};
        if (action == "start") {
            command["source"] = field(body, "source", 4, 6);
            if (command["source"] != "camera" && command["source"] != "test")
                throw ApiError(400, "Fonte inválida.");
            command["video"] = field(body, "video", 1, 1024);
            command["audio"] = field(body, "audio", 1, 1024);
        }
        auto rows = db_.query(
            "UPDATE edustream.transmitters SET command=$3::jsonb,command_expires_at=now()+interval '20 seconds' "
            "WHERE id=$1::bigint AND teacher_id=$2::bigint AND last_seen>now()-interval '12 seconds' "
            "AND (command IS NULL OR command_expires_at<=now()) "
            "AND ($4<>'stop' OR report->>'lesson_id'=$5) RETURNING id",
            {id, user["id"], command.dump(), action, lesson});
        if (rows.empty())
            throw ApiError(409, "Transmissor indisponível, ocupado ou conectado a outra aula.");
        return {{"id", command["id"]}};
    }

    json poll(const json &device, const json &report) {
        if (device["id"].is_null())
            return {{"paired", false}};
        auto completed = report.value("completed", std::string());
        auto rows = db_.query(
            "UPDATE edustream.transmitters SET last_seen=now(),report=$2::jsonb,"
            "command=CASE WHEN command_expires_at<=now() OR command->>'id'=$3 THEN NULL ELSE command END "
            "WHERE id=$1::bigint RETURNING command::text",
            {device["device_id"], report.dump(), completed});
        if (rows.empty())
            throw ApiError(401, "Vínculo revogado.");
        const auto &command = rows[0]["command"];
        return {{"paired", true}, {"owner", device["name"]},
                {"command", command.is_null() ? json(nullptr) : json::parse(command.get<std::string>())}};
    }

    void authorizeSignal(const json &device, const std::string &id, const std::string &commandId) {
        auto rows = db_.query(
            "UPDATE edustream.transmitters SET command=jsonb_set(command,'{authorized}','true') "
            "WHERE id=$1::bigint AND command_expires_at>now() AND command->>'id'=$2 "
            "AND command->>'lesson_id'=$3 AND command->>'action'='start' "
            "AND NOT (command ? 'authorized') RETURNING id",
            {device["device_id"], commandId, id});
        if (rows.empty())
            throw ApiError(409, "Comando de início expirado ou inválido.");
    }
};
} // namespace edu
