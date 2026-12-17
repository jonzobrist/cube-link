#include <string.h>
#include <jni.h>
#include <stdlib.h>
#include "tstt.h"

// Called serially by the keyboard's decoder worker.
JNIEXPORT jbyteArray JNICALL
Java_com_jonzobrist_cubelink_VoiceKeyboard_decode(JNIEnv *env, jclass cls, jstring path, jshortArray pcm) {
    static tstt_model *model;
    static char *loaded;
    const char *file = (*env)->GetStringUTFChars(env, path, NULL);
    if (!file) return NULL;
    if (!model || !loaded || strcmp(loaded, file)) {
        if (model) tstt_free(model);
        free(loaded);
        loaded = strdup(file);
        model = tstt_load(file);
        if (model) {
            tstt_set_threads(model, 2);
            if (strstr(file, "/cohere-")) tstt_set_language(model, "en");
        }
    }
    (*env)->ReleaseStringUTFChars(env, path, file);
    if (!model) return NULL;
    int n = (*env)->GetArrayLength(env, pcm);
    float *audio = malloc(n * sizeof(float));
    if (!audio) return NULL;
    jshort *data = (*env)->GetShortArrayElements(env, pcm, NULL);
    if (!data) { free(audio); return NULL; }
    for (int i=0; i<n; i++) audio[i] = data[i] / 32768.f;
    (*env)->ReleaseShortArrayElements(env, pcm, data, JNI_ABORT);
    char text[4096] = {0};
    int result = tstt_transcribe(model, audio, n, text, sizeof text);
    free(audio);
    if (result < 0) return NULL;
    jsize length = strnlen(text, sizeof text);
    jbyteArray output = (*env)->NewByteArray(env, length);
    if (output) (*env)->SetByteArrayRegion(env, output, 0, length, (const jbyte *)text);
    return output;
}
