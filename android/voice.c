#include <jni.h>
#include <stdlib.h>
#include "tstt.h"

// Called serially by the keyboard's decoder worker.
JNIEXPORT jstring JNICALL
Java_com_jonzobrist_cubelink_VoiceKeyboard_decode(JNIEnv *env, jclass cls, jstring path, jshortArray pcm) {
    static tstt_model *model;
    if (!model) {
        const char *file = (*env)->GetStringUTFChars(env, path, NULL);
        if (!file) return NULL;
        model = tstt_load(file);
        (*env)->ReleaseStringUTFChars(env, path, file);
        if (!model) return NULL;
        tstt_set_threads(model, 2);
    }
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
    return result < 0 ? NULL : (*env)->NewStringUTF(env, text);
}
