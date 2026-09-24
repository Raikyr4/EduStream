#pragma once
#include "database.hpp"
#include <algorithm>
#include <bcrypt.h>
#include <regex>
#include <windows.h>
namespace edu {
inline std::string randomToken() {
    unsigned char bytes[32];
    if (BCryptGenRandom(nullptr, bytes, sizeof(bytes), BCRYPT_USE_SYSTEM_PREFERRED_RNG) != 0)
        throw std::runtime_error("Falha ao gerar token");
    std::string s;
    for (auto b : bytes) {
        s += "0123456789abcdef"[b >> 4];
        s += "0123456789abcdef"[b & 15];
    }
    return s;
}
class Auth {
    Database &db_;

  public:
    explicit Auth(Database &db) : db_(db) {}
    json user(const std::string &cookie) {
        std::smatch m;
        if (!std::regex_search(cookie, m, std::regex("(?:^|;\\s*)edustream_session=([a-f0-9]{64})(?:;|$)")))
            throw ApiError(401, "Entre na sua conta para continuar.");
        auto rows = db_.query(
            "SELECT u.id,u.name,u.email,u.role FROM edustream.sessions s JOIN edustream.users u ON "
            "u.id=s.user_id WHERE token_hash=encode(digest($1,'sha256'),'hex') AND expires_at>now()",
            {m[1]});
        if (rows.empty())
            throw ApiError(401, "Sua sessao expirou. Entre novamente.");
        return rows[0];
    }
    std::pair<json, std::string> login(const json &body, bool signup) {
        auto email = field(body, "email", 3, 200);
        std::transform(email.begin(), email.end(), email.begin(),
                       [](unsigned char c) { return (char)std::tolower(c); });
        if (!std::regex_match(email, std::regex("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")))
            throw ApiError(400, "Informe um e-mail valido.");
        auto password = field(body, "password", 8, 72);
        json rows;
        if (signup) {
            auto name = field(body, "name", 2, 80), role = field(body, "role", 1, 10);
            if (role != "teacher" && role != "student")
                throw ApiError(400, "Perfil invalido.");
            rows = db_.query("INSERT INTO edustream.users(name,email,password_hash,role) "
                             "VALUES($1,$2,crypt($3,gen_salt('bf',10)),$4) RETURNING id,name,email,role",
                             {name, email, password, role});
        } else
            rows = db_.query("SELECT id,name,email,role FROM edustream.users WHERE email=$1 AND "
                             "password_hash=crypt($2,password_hash)",
                             {email, password});
        if (rows.empty())
            throw ApiError(401, "E-mail ou senha incorretos.");
        auto token = randomToken();
        db_.query("DELETE FROM edustream.sessions WHERE expires_at<now()");
        db_.query("INSERT INTO edustream.sessions(token_hash,user_id) "
                  "VALUES(encode(digest($1,'sha256'),'hex'),$2::bigint)",
                  {token, rows[0]["id"]});
        return {rows[0], token};
    }
    void logout(const std::string &cookie) {
        std::smatch m;
        if (std::regex_search(cookie, m, std::regex("edustream_session=([a-f0-9]{64})")))
            db_.query("DELETE FROM edustream.sessions WHERE token_hash=encode(digest($1,'sha256'),'hex')",
                      {m[1]});
    }
};
} // namespace edu
