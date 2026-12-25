The text reader this app uses, kept here so it works with no internet:

- `tesseract.min.js`, `worker.min.js`: tesseract.js 5.1.1 (Apache-2.0)
- `tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js`: tesseract.js-core 5.1.1 (Apache-2.0), the Tesseract engine
- `eng.traineddata.gz`: English, from @tesseract.js-data/eng 1.0.0 (4.0.0_best_int)

All three come from the npm registry, unchanged. For another language, add its `<code>.traineddata.gz` here and change LANG in `../index.html`.
