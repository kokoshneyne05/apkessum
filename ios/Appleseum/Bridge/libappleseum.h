#ifndef LIBAPPLESEUM_H
#define LIBAPPLESEUM_H

#include <stdlib.h>

#ifdef __cplusplus
extern "C" {
#endif

extern void Appleseum_Free(char* ptr);
extern char* Appleseum_Init(char* dataDir);
extern char* Appleseum_SignIn(char* email, char* password, char* code);
extern char* Appleseum_RestoreSession(char* sessionJSON);
extern char* Appleseum_SignOut(void);
extern char* Appleseum_GetCatalogProgress(void);
extern char* Appleseum_ListCatalog(void);
extern char* Appleseum_ListVersions(long long appId);
extern char* Appleseum_StartDownloadIPA(char* taskId, long long appId, char* versionId, char* outPath);
extern char* Appleseum_GetTransfer(char* taskId);
extern char* Appleseum_CancelTransfer(char* taskId);
extern char* Appleseum_DownloadIPA(long long appId, char* versionId, char* outPath);
extern char* Appleseum_InspectIPA(char* path);
extern char* Appleseum_RepackIPA(char* srcPath, char* dstPath, char* optsJSON);
extern char* Appleseum_UnbindIPA(char* srcPath, char* dstPath);
extern char* Appleseum_ExportDrmKey(void);
extern char* Appleseum_ExportAccountIPA(char* srcPath, char* dstPath, char* drmKeyToken);
extern char* Appleseum_MakePortableIPA(char* srcPath, char* dstPath);
extern char* Appleseum_FetchStoreIndex(char* cacheDir);
extern char* Appleseum_FetchStoreIcons(char* cacheDir);

#ifdef __cplusplus
}
#endif

#endif
