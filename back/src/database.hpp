#pragma once
#include "common.hpp"
#include <libpq-fe.h>
#include <memory>
#include <mutex>
#include <vector>
namespace edu {
class Database {
    PGconn *conn_;
    std::mutex mutex_;

  public:
    Database() {
        const char *keys[] = {"host", "port", "dbname", "user", "password", "connect_timeout", nullptr};
        std::string host = env("PGHOST", "127.0.0.1"), port = env("PGPORT", "5432"),
                    db = env("PGDATABASE", "postgres"), user = env("PGUSER", "postgres"),
                    pass = env("PGPASSWORD");
        const char *vals[] = {host.c_str(), port.c_str(), db.c_str(), user.c_str(),
                              pass.c_str(), "5",          nullptr};
        conn_ = PQconnectdbParams(keys, vals, 0);
        if (PQstatus(conn_) != CONNECTION_OK) {
            auto e = std::string(PQerrorMessage(conn_));
            PQfinish(conn_);
            throw std::runtime_error(e);
        }
        PQsetClientEncoding(conn_, "UTF8");
    }
    ~Database() { PQfinish(conn_); }
    json query(const std::string &sql, const std::vector<std::string> &args = {}) {
        std::lock_guard<std::mutex> lock(mutex_);
        std::vector<const char *> vals;
        for (auto &a : args)
            vals.push_back(a.c_str());
        std::unique_ptr<PGresult, decltype(&PQclear)> r(
            PQexecParams(conn_, sql.c_str(), (int)vals.size(), nullptr, vals.data(), nullptr, nullptr, 0),
            PQclear);
        if (!r ||
            (PQresultStatus(r.get()) != PGRES_TUPLES_OK && PQresultStatus(r.get()) != PGRES_COMMAND_OK)) {
            const char *code = r ? PQresultErrorField(r.get(), PG_DIAG_SQLSTATE) : nullptr;
            if (code && std::string(code) == "23505")
                throw ApiError(409, "Este e-mail ja esta cadastrado.");
            throw std::runtime_error(r ? PQresultErrorMessage(r.get()) : "Falha no PostgreSQL");
        }
        json rows = json::array();
        for (int i = 0; i < PQntuples(r.get()); i++) {
            json row = json::object();
            for (int c = 0; c < PQnfields(r.get()); c++) {
                auto name = PQfname(r.get(), c);
                if (PQgetisnull(r.get(), i, c))
                    row[name] = nullptr;
                else
                    row[name] = std::string(PQgetvalue(r.get(), i, c));
            }
            rows.push_back(row);
        }
        return rows;
    }
    void migrate(const std::string &path) {
        std::lock_guard<std::mutex> lock(mutex_);
        auto sql = "BEGIN;\n" + readFile(path) + "\nCOMMIT;";
        auto *r = PQexec(conn_, sql.c_str());
        if (PQresultStatus(r) != PGRES_COMMAND_OK) {
            std::string e = PQresultErrorMessage(r);
            PQclear(r);
            throw std::runtime_error(e);
        }
        PQclear(r);
    }
};
} // namespace edu
