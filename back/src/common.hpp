#pragma once
#include "json.hpp"
#include <cstdlib>
#include <fstream>
#include <sstream>
#include <stdexcept>
#include <string>
namespace edu {
using json = nlohmann::json;
struct ApiError : std::runtime_error {
    int status;
    ApiError(int s, const std::string &m) : runtime_error(m), status(s) {}
};
inline std::string env(const char *key, const std::string &fallback = "") {
    const char *v = std::getenv(key);
    return v ? v : fallback;
}
inline std::string readFile(const std::string &path) {
    std::ifstream f(path, std::ios::binary);
    if (!f)
        throw std::runtime_error("Arquivo nao encontrado: " + path);
    std::ostringstream s;
    s << f.rdbuf();
    return s.str();
}
inline void loadEnv(const std::string &path) {
    std::ifstream f(path);
    std::string line;
    while (std::getline(f, line)) {
        if (!line.empty() && line.back() == '\r')
            line.pop_back();
        auto p = line.find('=');
        if (p == std::string::npos || line[0] == '#')
            continue;
        auto k = line.substr(0, p), v = line.substr(p + 1);
        if (!std::getenv(k.c_str()))
            _putenv_s(k.c_str(), v.c_str());
    }
}
inline std::string field(const json &j, const char *key, size_t min, size_t max) {
    if (!j.contains(key) || !j[key].is_string())
        throw ApiError(400, std::string("Campo invalido: ") + key);
    auto s = j[key].get<std::string>();
    if (s.size() < min || s.size() > max || s.find('\0') != std::string::npos ||
        s.find_first_not_of(" \r\n\t") == std::string::npos)
        throw ApiError(400, std::string("Verifique o campo: ") + key);
    return s;
}
} // namespace edu
