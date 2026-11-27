#pragma once
#include "database.hpp"
namespace edu {
class Lessons {
    Database &db_;
    const std::string select_ =
        "SELECT l.*,u.name AS teacher_name,(SELECT count(*) FROM edustream.attendance a WHERE "
        "a.lesson_id=l.id AND a.last_seen>now()-interval '35 seconds') AS viewers FROM edustream.lessons l "
        "JOIN edustream.users u ON u.id=l.teacher_id ";

  public:
    explicit Lessons(Database &db) : db_(db) {}
    json list() {
        return db_.query(select_ + "ORDER BY CASE l.status WHEN 'live' THEN 0 WHEN 'starting' THEN 1 "
                                   "WHEN 'ready' THEN 2 ELSE 3 END,l.created_at DESC LIMIT 200");
    }
    json get(const std::string &id) {
        auto rows = db_.query(select_ + "WHERE l.id=$1::bigint", {id});
        if (rows.empty())
            throw ApiError(404, "Aula nao encontrada.");
        return rows[0];
    }
    void own(const json &lesson, const json &user) {
        if (user["role"] != "teacher" || lesson["teacher_id"] != user["id"])
            throw ApiError(403, "Somente o professor desta aula pode controla-la.");
    }
    json create(const json &j, const json &user) {
        if (user["role"] != "teacher")
            throw ApiError(403, "Apenas professores podem criar aulas.");
        auto title = field(j, "title", 3, 120), subject = field(j, "subject", 2, 60);
        std::string description = j.value("description", std::string());
        if (description.size() > 2000)
            throw ApiError(400, "Descricao muito longa.");
        auto r = db_.query("INSERT INTO edustream.lessons(teacher_id,title,subject,description) "
                           "VALUES($1::bigint,$2,$3,$4) RETURNING id",
                           {user["id"], title, subject, description});
        return get(r[0]["id"]);
    }
    void heartbeat(const std::string &id, const json &user) {
        auto lesson = get(id);
        if (lesson["status"] != "live")
            throw ApiError(409, "A aula nao esta ao vivo.");
        if (lesson["teacher_id"] == user["id"])
            return;
        db_.query("INSERT INTO edustream.attendance(lesson_id,user_id) VALUES($1::bigint,$2::bigint) ON "
                  "CONFLICT(lesson_id,user_id) DO UPDATE SET last_seen=now()",
                  {id, user["id"]});
    }
    json messages(const std::string &id) {
        get(id);
        return db_.query("SELECT * FROM (SELECT m.id,m.body,m.created_at,u.name,u.role FROM "
                         "edustream.messages m JOIN edustream.users u ON u.id=m.user_id WHERE "
                         "m.lesson_id=$1::bigint ORDER BY m.id DESC LIMIT 100) recent ORDER BY id::bigint",
                         {id});
    }
    void send(const std::string &id, const json &user, const json &j) {
        auto lesson = get(id);
        if (lesson["status"] != "live")
            throw ApiError(409, "O chat fica disponivel durante a transmissao.");
        db_.query("INSERT INTO edustream.messages(lesson_id,user_id,body) VALUES($1::bigint,$2::bigint,$3)",
                  {id, user["id"], field(j, "body", 1, 1000)});
    }
};
} // namespace edu
