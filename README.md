# PhotoID Studio

%100 yerel çalışan, internetsiz, filigransız **biyometrik ve vesikalık fotoğraf stüdyosu**. Tüm yüz algılama, arka plan temizleme, kenar arındırma, 600 DPI çıktı alma ve baskı düzeni hazırlama işlemleri doğrudan kullanıcının kendi bilgisayarında gerçekleşir — hiçbir fotoğraf buluta yüklenmez.

## Öne Çıkan Özellikler
- **Otomatik GPU Hızlandırma (Windows DirectML) + CPU Yedeği:** Sistemdeki harici veya dahili ekran kartını (NVIDIA, AMD, Intel) DXGI üzerinden otomatik algılar ve `onnxruntime-directml` ile hızlandırır; uyumlu GPU bulunmayan bilgisayarlarda, Linux veya macOS'ta sorunsuzca çok çekirdekli CPU moduna geçer.
- **Yüksek Kaliteli Arka Plan Silme (`RMBG-1.4`):** Kenar kılavuzlu filtreleme (`guided filter`) ve ön plan renk arındırması sayesinde saç/omuz kenarlarındaki renk halkalarını temizler.
- **Hazır Ülke Şablonları:** Türkiye Biyometrik (`50 × 60 mm`), Türkiye Vesikalık (`45 × 60 mm`), Schengen/AB Pasaport (`35 × 45 mm`), ABD Vize/Green Card (`51 × 51 mm`), İngiltere Pasaport (`35 × 45 mm`) ve özel ölçü desteği.
- **Akıllı Yüz Hizalama (`YuNet`) & Tek Tıkla Hazırlık:** Göz çizgisi, burun ve ağız eksenine göre kafa eğikliğini düzeltir ve biyometrik oranlara yerleştirir.
- **600 DPI Tekli Çıktı, Çoklu Baskı Sayfası (10×15, 13×18, A4), ZIP Paket & `.photoid` Proje Dosyası.**

---

## Kullanıcılar İçin Kurulum (Windows — Kod Bilmeden)

GitHub [Releases](https://github.com/mvk-labs/photoid-studio/releases/latest) sayfasından hazır derlenmiş paketlerden birini indirmeniz yeterlidir:
1. **`PhotoID_Studio_Kurulum.exe` (Önerilen):** Klasik Windows kurulum sihirbazı — Masaüstü kısayolu ekler ve `.photoid` proje dosyalarını ilişkilendirir. Hızlı açılır.
2. **`PhotoID Studio.exe` (Tek Dosya Taşınabilir):** Kurulum gerektirmez, doğrudan çalışır.

> Hazır `.exe` sürümlerinin içinde tüm yapay zeka modelleri (`rmbg14.onnx`, `yunet.onnx`, `pphumanseg.onnx`) ve GPU sürücü kütüphaneleri gömülü gelir. Ek kurulum gerekmez.

---

## Geliştiriciler İçin Kaynak Koddan Çalıştırma

### 1) Hızlı Kurulum (Windows)
Depoyu indirdikten sonra klasördeki `Kurulum_ve_Baslat.bat` dosyasına çift tıklamanız yeterlidir. Otomatik olarak `.venv` oluşturur, paketleri kurar, `RMBG-1.4` modelini indirir ve uygulamayı açar.

### 2) Manuel Kurulum (Windows / macOS / Linux)
```bash
git clone https://github.com/mvk-labs/photoid-studio.git
cd photoid-studio

python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
source .venv/bin/activate

pip install -r requirements.txt
python download_models.py   # models/rmbg14.onnx (~168 MB) dosyasini indirir
python app.py
```

### Windows Kurulum Paketi (`.exe`) Derleme
```bat
build_exe.bat
```
> Derleme sırasında [Inno Setup 6](https://jrsoftware.org/isinfo.php) kuruluysa `dist_onedir\` çıktısına ek olarak `dist_setup\PhotoID_Studio_Kurulum.exe` de otomatik oluşturulur.

---

## GitHub'a Yükleme Notu (Önemli)
GitHub, normal `git push` işlemlerinde **100 MB üzeri dosyalara** izin vermez. Bu nedenle:
- `models/rmbg14.onnx` (~168 MB) `.gitignore` ile kaynak kod deposunun dışında tutulmuştur; kullanıcılar/geliştiriciler `python download_models.py` ile otomatik indirir.
- Yüz algılama (`models/yunet.onnx`) ve hafif segmentasyon yedeği (`models/pphumanseg.onnx`) repoda doğrudan yer alır.
- Son kullanıcılar için derlenen `PhotoID_Studio_Kurulum.exe` ve `PhotoID Studio.exe` dosyalarını **GitHub Releases** (Release Assets, dosya başı 2 GB'a kadar destekler) bölümüne yüklemeniz önerilir.

## Lisans
Bu projenin kaynak kodları **MIT Lisansı** ([LICENSE](LICENSE)) ile lisanslanmıştır. Üçüncü taraf kütüphane ve model ağırlıklarının lisans bilgileri için [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) dosyasına bakın (özellikle `RMBG-1.4` ağırlıkları ticari olmayan kullanım kapsamındadır).
