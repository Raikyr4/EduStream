#pragma once
#include "process.hpp"
#include <winhttp.h>
#include <wincrypt.h>
#include <memory>

namespace edu {
struct HttpReply {
    int status;
    std::string body, cookie;
};

inline HttpReply httpsRequest(const std::string &host, unsigned short port, const std::string &method,
                              const std::string &path, const std::string &headers, std::string payload) {
    struct HttpHandle {
        HINTERNET value;
        ~HttpHandle() { if (value) WinHttpCloseHandle(value); }
    };
    auto fail = [] { return ApiError(502, "Não foi possível conectar ao servidor HTTPS."); };
    HttpHandle session{WinHttpOpen(L"EduStream Transmissor", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                                   WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0)};
    if (!session.value || !WinHttpSetTimeouts(session.value, 5000, 5000, 5000, 10000))
        throw fail();
    HttpHandle connection{WinHttpConnect(session.value, widen(host).c_str(), port, 0)};
    if (!connection.value)
        throw fail();
    HttpHandle request{WinHttpOpenRequest(connection.value, widen(method).c_str(), widen(path).c_str(),
                                          nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES,
                                          WINHTTP_FLAG_SECURE)};
    DWORD redirects = WINHTTP_OPTION_REDIRECT_POLICY_NEVER;
    if (!request.value || !WinHttpSetOption(request.value, WINHTTP_OPTION_REDIRECT_POLICY, &redirects, sizeof(redirects)) ||
        !WinHttpSendRequest(request.value, widen(headers).c_str(), DWORD(-1), payload.data(),
                            static_cast<DWORD>(payload.size()), static_cast<DWORD>(payload.size()), 0) ||
        !WinHttpReceiveResponse(request.value, nullptr))
        throw fail();
    DWORD status = 0, size = sizeof(status);
    if (!WinHttpQueryHeaders(request.value, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                              WINHTTP_HEADER_NAME_BY_INDEX, &status, &size, WINHTTP_NO_HEADER_INDEX))
        throw fail();
    wchar_t cookie[512]{};
    size = sizeof(cookie);
    WinHttpQueryHeaders(request.value, WINHTTP_QUERY_SET_COOKIE, WINHTTP_HEADER_NAME_BY_INDEX,
                        cookie, &size, WINHTTP_NO_HEADER_INDEX);
    std::wstring cookieText(cookie);
    std::string response;
    char buffer[4096];
    DWORD bytes = 0;
    do {
        if (!WinHttpReadData(request.value, buffer, sizeof(buffer), &bytes))
            throw fail();
        response.append(buffer, bytes);
        if (response.size() > 1048576)
            throw ApiError(502, "Resposta do servidor muito grande.");
    } while (bytes);
    return {static_cast<int>(status), response, std::string(cookieText.begin(), cookieText.end())};
}

inline std::string protectCredential(std::string value, bool decrypt) {
    DATA_BLOB input{static_cast<DWORD>(value.size()), reinterpret_cast<BYTE *>(value.data())}, result{};
    auto ok = decrypt ? CryptUnprotectData(&input, nullptr, nullptr, nullptr, nullptr, CRYPTPROTECT_UI_FORBIDDEN, &result)
                      : CryptProtectData(&input, L"EduStream", nullptr, nullptr, nullptr, CRYPTPROTECT_UI_FORBIDDEN, &result);
    if (!ok)
        throw std::runtime_error("Não foi possível acessar a credencial local.");
    std::unique_ptr<void, decltype(&LocalFree)> bytes(result.pbData, LocalFree);
    return std::string(reinterpret_cast<char *>(bytes.get()), result.cbData);
}
} // namespace edu
