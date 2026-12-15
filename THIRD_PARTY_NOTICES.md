# Third-party notices

Benchmark Atlas is distributed under the MIT License in [LICENSE](LICENSE).
The composite-index implementation in `backend/src/analysis.rs` adapts scoring
logic from the two MIT-licensed projects below. Their copyright notices and
license texts are reproduced as required by the MIT License.

## LLM Benchmark

- Repository: <https://github.com/781316853/llm-benchmark>
- Reviewed commit: `849e44d28fb02d512832d4e1cf6a8e07731beca8` (2026-12-15)
- Reference file: `js/compare.js`
- Adapted for Atlas: median/MAD robust standardization with IQR and
  population-standard-deviation fallbacks, ±3 clipping, the `50 + 15 × z`
  display scale, score tolerance bands, strict common-benchmark dominance
  ordering, logistic common-benchmark pair balance, and the equal-weight
  preset action.

```
MIT License

Copyright (c) 2025-2026 781316853

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## AICoderMap

- Repository: <https://github.com/sungurerdim/aicodermap>
- Reviewed commit: `ea164ec2ff0b40bf7935de722664c32190a16fe5` (2026-12-02)
- Reference files: `assets/js/scoring.js`, `data/sources-whitelist.json`
- Adapted for Atlas: empirical-Bayes shrinkage toward a benchmark-median prior
  (`priorWeight = 30`, `confThreshold = 0.65`, `sigmaPenaltyMax = 18`) and the
  coverage-aware rank-gate rationale.

```
MIT License

Copyright (c) 2026 Sungur Zahid Erdim

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Project reviewed but not incorporated

The following projects were reviewed for design and methodology only. No source
code from them is included in Benchmark Atlas:

- `verseles/showdown` — AGPL-3.0; not copied because its license is not
  compatible with distributing Atlas under MIT.
- `maxencefrenette/all-the-benchmarks` — MIT; its equal-weight min–max
  methodology was reviewed, but no code was copied.
- `teron131/model-atlas`, `MR820/llm-rank`, `TedoHarisC/AIModelWindowsWidget`,
  `JSturdivant/ai-leaderboard` — no license file was found in their repositories
  when reviewed on 2026-12-16, so no code was copied.

Benchmark scores, names, and trademarks remain the property of their original
publishers; see the “许可与署名” section in [README.md](README.md).
