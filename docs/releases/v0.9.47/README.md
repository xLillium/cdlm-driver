# v0.9.47 · High-refresh driving on WebGPU

[Take the rainy night tour](https://cdlm-driver.vercel.app/?tour&quality=high&night&rain) · [Drive the RIVE](https://cdlm-driver.vercel.app/?drive&quality=high) · [Try the Clio](https://cdlm-driver.vercel.app/?drive&car=clio&quality=high)

[![The RIVE 37 GT on a rain-slick street in Langeais at night](https://cdlm-driver.vercel.app/releases/v0.9.47/hero.png)](https://cdlm-driver.vercel.app/?tour&quality=high&night&rain)

### From the bridge to the château

Start the tour and press **J** to take the wheel. On a high-refresh display, **High · Auto 120** targets 120 fps on WebGPU. It adjusts the scene resolution as the road gets busier while keeping the interface sharp. Choose [High · Native](https://cdlm-driver.vercel.app/?drive&quality=native) for fixed resolution. Photo Mode uses the full output size of your preset.

### What changed

- The game downloads smaller files for the street map, trees, terrain and lighting. It starts preparing WebGPU shaders while the town loads.
- The renderer reuses more of the work shared by the road, mirrors and shadows. It also limits how many frames can wait for the GPU, so the controls stay responsive under load.
- Traffic prepares upcoming routes across several simulation steps to reduce sudden bursts of work at junctions.

### How it ran

One 185-second rainy night tour averaged **107.05 fps** at 1920 × 1080 output with adaptive resolution on an RTX 2080 Ti and Ryzen 7 3800X in headless Chromium. The longest frame interval was 55.5 ms. Dense streets, weather and camera changes can still cause dips below 120 fps.

[Launch and driving measurements](https://github.com/xLillium/cdlm-driver/blob/v0.9.47/docs/webgpu-driving.md) · [Traffic and frame times](https://github.com/xLillium/cdlm-driver/blob/v0.9.47/docs/webgpu-cpu.md) · [Changes since v0.9.46](https://github.com/xLillium/cdlm-driver/compare/v0.9.46...v0.9.47)
