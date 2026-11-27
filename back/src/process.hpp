#pragma once
// Supervised child processes (GStreamer) shared by the streaming server and the
// professor's transmitter. A Job Object guarantees that the child stops even if
// the parent crashes; only the log handle is inherited by the child.
#include "common.hpp"
#include <filesystem>
#include <vector>
#include <windows.h>
namespace edu {
namespace fs = std::filesystem;

inline std::wstring widen(const std::string &s) {
    if (s.empty())
        return {};
    int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0);
    std::wstring w(n, L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), w.data(), n);
    return w;
}

// Quotes one argument following the CommandLineToArgvW rules.
inline std::string quoteArg(const std::string &arg) {
    if (!arg.empty() && arg.find_first_of(" \t\n\v\"") == std::string::npos)
        return arg;
    std::string out = "\"";
    size_t slashes = 0;
    for (char c : arg) {
        if (c == '\\') {
            slashes++;
            continue;
        }
        if (c == '"')
            out.append(slashes * 2 + 1, '\\');
        else
            out.append(slashes, '\\');
        slashes = 0;
        out += c;
    }
    out.append(slashes * 2, '\\');
    return out + "\"";
}

// Quotes a property value for the gst-launch pipeline syntax.
inline std::string gstValue(const std::string &value) {
    std::string out = "\"";
    for (char c : value) {
        if (c == '\\' || c == '"')
            out += '\\';
        out += c;
    }
    return out + "\"";
}

inline std::string gstreamerBin() {
    auto configured = env("GSTREAMER_BIN");
    if (!configured.empty() && fs::exists(fs::path(configured) / "gst-launch-1.0.exe"))
        return configured;
    for (auto candidate : {"C:/Program Files/gstreamer/1.0/msvc_x86_64/bin",
                           "C:/Program Files/gstreamer/1.0/mingw_x86_64/bin", "../.tools/gstreamer/bin"})
        if (fs::exists(fs::path(candidate) / "gst-launch-1.0.exe"))
            return candidate;
    return configured.empty() ? "C:/Program Files/gstreamer/1.0/msvc_x86_64/bin" : configured;
}
inline fs::path gstTool(const std::string &name) { return fs::path(gstreamerBin()) / (name + ".exe"); }

// Returns the last bytes of a log file, for error messages.
inline std::string tailFile(const fs::path &path, size_t bytes = 1500) {
    std::ifstream f(path, std::ios::binary);
    if (!f)
        return "";
    f.seekg(0, std::ios::end);
    auto size = (size_t)f.tellg();
    f.seekg(size > bytes ? size - bytes : 0);
    std::ostringstream s;
    s << f.rdbuf();
    return s.str();
}

class ChildProcess {
    HANDLE process_ = nullptr, job_ = nullptr;

  public:
    ChildProcess() = default;
    ChildProcess(const ChildProcess &) = delete;
    ChildProcess &operator=(const ChildProcess &) = delete;
    ~ChildProcess() { terminate(); }

    void start(const fs::path &exe, const std::vector<std::string> &args, const fs::path &log) {
        terminate();
        std::string command = quoteArg(exe.u8string());
        for (auto &a : args)
            command += " " + quoteArg(a);
        auto wcommand = widen(command);
        SECURITY_ATTRIBUTES sa{sizeof(sa), nullptr, TRUE};
        HANDLE out = CreateFileW(log.wstring().c_str(), GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &sa,
                                 CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
        if (out == INVALID_HANDLE_VALUE)
            throw std::runtime_error("Falha ao criar log do processo");
        SIZE_T size = 0;
        InitializeProcThreadAttributeList(nullptr, 1, 0, &size);
        std::vector<char> buffer(size);
        auto attributes = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(buffer.data());
        STARTUPINFOEXW si{};
        si.StartupInfo.cb = sizeof(si);
        si.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
        si.StartupInfo.hStdOutput = out;
        si.StartupInfo.hStdError = out;
        si.StartupInfo.hStdInput = nullptr;
        if (!InitializeProcThreadAttributeList(attributes, 1, 0, &size) ||
            !UpdateProcThreadAttribute(attributes, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, &out, sizeof(out),
                                       nullptr, nullptr)) {
            CloseHandle(out);
            throw std::runtime_error("Falha ao preparar processo");
        }
        si.lpAttributeList = attributes;
        job_ = CreateJobObjectW(nullptr, nullptr);
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        if (!job_ || !SetInformationJobObject(job_, JobObjectExtendedLimitInformation, &limits, sizeof(limits))) {
            DeleteProcThreadAttributeList(attributes);
            CloseHandle(out);
            terminate();
            throw std::runtime_error("Falha ao configurar processo supervisionado");
        }
        PROCESS_INFORMATION pi{};
        BOOL ok = CreateProcessW(nullptr, wcommand.data(), nullptr, nullptr, TRUE,
                                 CREATE_NO_WINDOW | CREATE_SUSPENDED | EXTENDED_STARTUPINFO_PRESENT, nullptr,
                                 nullptr, &si.StartupInfo, &pi);
        DeleteProcThreadAttributeList(attributes);
        CloseHandle(out);
        if (!ok) {
            terminate();
            throw ApiError(503, "Nao foi possivel iniciar o GStreamer (" + exe.u8string() + ").");
        }
        process_ = pi.hProcess;
        if (!AssignProcessToJobObject(job_, process_)) {
            TerminateProcess(process_, 1);
            CloseHandle(pi.hThread);
            terminate();
            throw std::runtime_error("Falha ao supervisionar processo");
        }
        ResumeThread(pi.hThread);
        CloseHandle(pi.hThread);
    }
    bool alive() const { return process_ && WaitForSingleObject(process_, 0) == WAIT_TIMEOUT; }
    bool wait(DWORD ms) const { return !process_ || WaitForSingleObject(process_, ms) == WAIT_OBJECT_0; }
    void terminate() {
        if (job_) {
            CloseHandle(job_); // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE ends the child
            job_ = nullptr;
        }
        if (process_) {
            TerminateProcess(process_, 1);
            WaitForSingleObject(process_, 3000);
            CloseHandle(process_);
            process_ = nullptr;
        }
    }
};
} // namespace edu
