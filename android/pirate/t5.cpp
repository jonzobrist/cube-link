// Fixed T5-small inference for the verified Cube Link pirate pack.
// One encoder pass, then greedy decoding with per-layer key/value caches.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <fcntl.h>
#include <stdexcept>
#include <string>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>
#include <vector>
#ifdef __ANDROID__
#include <jni.h>
#else
#include <iostream>
#endif

namespace {
using Vec=std::vector<float>;
using Rows=std::vector<Vec>;
constexpr int D=512, Heads=8, Width=64, Limit=128;
constexpr size_t Bytes=61318414;
struct File {
    const uint8_t *base,*p;
    explicit File(const char *path) {
        int fd=open(path,O_RDONLY);
        struct stat s{};
        if(fd<0) throw std::runtime_error("Missing pack");
        bool valid=fstat(fd,&s)==0 && s.st_size==Bytes;
        void *ptr=valid?mmap(nullptr,Bytes,PROT_READ,MAP_PRIVATE,fd,0):MAP_FAILED;
        close(fd);
        if(ptr==MAP_FAILED) throw std::runtime_error("Bad pack");
        p=base=static_cast<const uint8_t*>(ptr);
    }
    ~File(){munmap(const_cast<uint8_t*>(base),Bytes);}
    const uint8_t *take(size_t n) {
        if(n>Bytes-size_t(p-base)) throw std::runtime_error("Truncated pack");
        auto start=p; p+=n; return start;
    }
    const float *floats(int n){return reinterpret_cast<const float*>(take(n*sizeof(float)));}
};
struct Matrix {
    int rows,cols;
    const float *scale;
    const int8_t *weights;
    Matrix(File &f,int r=D,int c=D):rows(r),cols(c),scale(f.floats(r)),
        weights(reinterpret_cast<const int8_t*>(f.take(r*c))){}
    Vec embed(int id) const {
        Vec out(D);
        for(int i=0;i<D;i++) out[i]=scale[id]*weights[id*D+i];
        return out;
    }
    Vec operator()(const Vec &x) const {
        float peak=1e-10f;
        for(float a:x) peak=std::max(peak,std::abs(a));
        float step=peak/127.f;
        int8_t q[2048];
        for(int i=0;i<cols;i++) q[i]=int8_t(std::nearbyint(x[i]/step));
        Vec y(rows);
        for(int r=0;r<rows;r++) {
            const int8_t *w=weights+r*cols;
            int sum=0;
            for(int i=0;i<cols;i++) sum+=int(q[i])*int(w[i]);
            y[r]=sum*step*scale[r];
        }
        return y;
    }
};
Vec norm(const Vec &x,const float *g) {
    float ss=0;
    for(float a:x) ss+=a*a;
    float inv=1.f/std::sqrt(ss/D+1e-6f);
    Vec y(D);
    for(int i=0;i<D;i++) y[i]=x[i]*inv*g[i];
    return y;
}
void add(Vec &x,const Vec &y){for(int i=0;i<D;i++) x[i]+=y[i];}
int bucket(int delta,bool encoder) {
    int half=encoder?16:32,exact=half/2;
    int n=std::abs(delta);
    int b=n<exact?n:std::min(half-1,exact+int(std::log(double(n)/exact)/std::log(128./exact)*exact));
    return b+(encoder && delta>0?16:0);
}
struct Attention {
    const float *gain;
    Matrix q,k,v,o;
    Rows keys,values;
    explicit Attention(File &f):gain(f.floats(D)),q(f),k(f),v(f),o(f){}
    void cache(const Vec &x){keys.push_back(k(x)); values.push_back(v(x));}
    void apply(Vec &x,const Vec &input,const float *bias,int pos,bool encoder) const {
        Vec query=q(input),context(D);
        for(int h=0;h<Heads;h++) {
            float scores[Limit],peak=-INFINITY,total=0;
            int start=h*Width;
            for(int j=0;j<int(keys.size());j++) {
                float score=bias?bias[Heads*bucket(j-pos,encoder)+h]:0;
                for(int i=start;i<start+Width;i++) score+=query[i]*keys[j][i];
                scores[j]=score;
                peak=std::max(peak,score);
            }
            for(size_t j=0;j<keys.size();j++) {
                float a=std::exp(scores[j]-peak);
                total+=a;
                for(int i=start;i<start+Width;i++) context[i]+=a*values[j][i];
            }
            for(int i=start;i<start+Width;i++) context[i]/=total;
        }
        add(x,o(context));
    }
};
struct Feed {
    const float *gain;
    Matrix wi,wo;
    explicit Feed(File &f):gain(f.floats(D)),wi(f,2048,D),wo(f,D,2048){}
    void apply(Vec &x) const {
        Vec y=wi(norm(x,gain));
        for(float &a:y) a=std::max(0.f,a);
        add(x,wo(y));
    }
};
struct Decoder {
    Attention self,cross;
    Feed ff;
    explicit Decoder(File &f):self(f),cross(f),ff(f){}
};
struct Vocabulary {
    std::vector<std::string> pieces;
    Vec scores;
    std::vector<int> first[128];
    explicit Vocabulary(File &f) {
        for(int i=0;i<32000;i++) {
            float score;
            memcpy(&score,f.take(4),4);
            size_t n=*f.take(1);
            pieces.emplace_back(reinterpret_cast<const char*>(f.take(n)),n);
            scores.push_back(score);
            if(i>=3 && n && uint8_t(pieces.back()[0])<128) first[int(pieces.back()[0])].push_back(i);
        }
    }
    std::vector<int> encode(const std::string &line) {
        std::string text=" translate English to Pirate:";
        bool space=true;
        for(unsigned char c:line) {
            if(c<32 || c>126) return {};
            if(c==' ') {space=true;continue;}
            if(space) text+=' ';
            text+=c; space=false;
        }
        Vec best(text.size()+1,-INFINITY);
        std::vector<int> token(text.size()+1,-1),ids;
        best[0]=0;
        for(size_t i=0;i<text.size();i++) {
            for(int id:first[int(text[i])]) {
                const auto &part=pieces[id];
                size_t j=i+part.size();
                if(text.compare(i,part.size(),part)==0 && best[i]+scores[id]>best[j]) {
                    best[j]=best[i]+scores[id]; token[j]=id;
                }
            }
        }
        for(size_t i=text.size();i;) {
            int id=token[i];
            if(id<0 || ids.size()>=Limit-1) return {};
            ids.push_back(id); i-=pieces[id].size();
        }
        std::reverse(ids.begin(),ids.end());
        ids.push_back(1);
        return ids;
    }
};
std::string rewrite(const char *path,const char *line) {
    File f(path);
    if(memcmp(f.take(8),"CLT5Q8V1",8)) return {};
    Matrix shared(f,32128);
    const float *encBias=f.floats(32*Heads);
    std::vector<Attention> enc;
    std::vector<Feed> feeds;
    for(int i=0;i<6;i++){enc.emplace_back(f); feeds.emplace_back(f);}
    const float *encNorm=f.floats(D),*decBias=f.floats(32*Heads);
    std::vector<Decoder> dec;
    for(int i=0;i<6;i++) dec.emplace_back(f);
    const float *decNorm=f.floats(D);
    Vocabulary vocab(f);
    auto ids=vocab.encode(line);
    if(ids.empty()) return {};
    Rows states;
    for(int id:ids) states.push_back(shared.embed(id));
    for(int l=0;l<6;l++) {
        auto &a=enc[l];
        Rows inputs;
        for(auto &x:states){inputs.push_back(norm(x,a.gain));a.cache(inputs.back());}
        for(int i=0;i<int(ids.size());i++) {
            a.apply(states[i],inputs[i],encBias,i,true);
            feeds[l].apply(states[i]);
        }
    }
    for(auto &x:states) {
        Vec y=norm(x,encNorm);
        for(auto &layer:dec) layer.cross.cache(y);
    }
    int id=0;
    std::string result;
    for(int pos=0;pos<Limit;pos++) {
        Vec x=shared.embed(id);
        for(auto &layer:dec) {
            Vec input=norm(x,layer.self.gain);
            layer.self.cache(input);
            layer.self.apply(x,input,decBias,pos,false);
            layer.cross.apply(x,norm(x,layer.cross.gain),nullptr,0,false);
            layer.ff.apply(x);
        }
        auto logits=shared(norm(x,decNorm));
        id=int(std::max_element(logits.begin(),logits.end())-logits.begin());
        if(id==1) return result;
        if(id<3 || id>=32000 || vocab.pieces[id].empty()) return {};
        result+=vocab.pieces[id];
    }
    return {}; // Never return a truncated generation.
}
}
#ifdef __ANDROID__
extern "C" JNIEXPORT jstring JNICALL Java_com_jonzobrist_cubelink_Pirate_rewrite(
    JNIEnv *env,jclass,jstring path,jstring line) {
    auto file=env->GetStringUTFChars(path,nullptr);
    if(!file) return nullptr;
    auto input=env->GetStringUTFChars(line,nullptr);
    jstring result=nullptr;
    if(input) {
        try { result=env->NewStringUTF(rewrite(file,input).c_str()); }
        catch(const std::exception &) {}
        env->ReleaseStringUTFChars(line,input);
    }
    env->ReleaseStringUTFChars(path,file);
    return result;
}
#else
int main(int argc,char **argv) {
    for(int i=2;i<argc;i++) std::cout<<rewrite(argv[1],argv[i])<<"\n";
}
#endif
