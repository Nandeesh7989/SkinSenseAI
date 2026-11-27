# SkinSense AI — Deep Learning Model Repository (Phase 3)

This directory houses pre-trained weights and serialized models for the Convolutional Neural Network (CNN) skin characteristic inference engine.

## Supported Model Formats:
- PyTorch: `model.pt` or `efficientnet_skin.pt`
- ONNX: `model.onnx` or `efficientnet_skin.onnx`
- TensorFlow / Keras SavedModel: `saved_model/` or `model.h5`

## Default Architecture:
- Backbone: **EfficientNet-B0** (Configurable to MobileNetV3, ResNet-50)
- Input: Standardized RGB image tensor $512 \times 512 \times 3$, normalized with ImageNet stats.
- Output: Multi-label sigmoid probabilities for 7 visual characteristics:
  1. `acne_like`
  2. `pigmentation`
  3. `dark_spots`
  4. `redness`
  5. `dryness`
  6. `oiliness`
  7. `uneven_texture`

## Operational Modes:
- **PRODUCTION MODE**: Automatically activated when a valid model weight file is detected in this directory. Displays badge: `AI Model Analysis`.
- **DEVELOPMENT MODE**: Activated when no weight file is present. Uses deterministic computer vision feature extraction based on actual image pixels (color channels, Laplacian texture gradient, luminance histograms). Displays badge: `Demo Analysis`.

