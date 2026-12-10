# -*- coding: utf-8 -*-
"""
Smart Agriculture - Upgraded Multi-Dataset MobileNetV2 Pipeline
================================================================
Unifies all available labeled crop/leaf/fruit/vegetable datasets:
  - PlantVillage (local subset or full Kaggle emmarex/plantdisease)
  - PlantDoc-Dataset (real-world field leaf images from GitHub)
  - Fruits-360 (fruits-360-100x100 fruit & vegetable classes from GitHub)
  - Plant Pathology 2021 (optional Kaggle competition folder if supplied)
  - Vegetable Image Dataset (optional Kaggle folder if supplied)

Steps performed:
  1. Discover & map raw folders onto canonical labels (with part: leaf/fruit/vegetable
     and healthy/diseased metadata).
  2. Verify every image, remove corrupt/tiny files, convert to RGB.
  3. Deduplicate globally using MD5 (exact) + 64-bit dHash (perceptual).
  4. Stratified 70% Train / 15% Validation / 15% Held-Out Test split (no leakage).
  5. Save standardized 224x224 JPEG images to data/processed/{train,val,test}/.
  6. Phase 1: MobileNetV2 frozen transfer learning with augmentation & class weights.
  7. Phase 2: Fine-tune top 30 layers of MobileNetV2 (BatchNorm frozen) at low LR.
  8. Evaluate on the unseen held-out test set and report real accuracy, loss,
     macro/weighted F1, per-part accuracy, and healthy-vs-diseased accuracy.
  9. Save model, class_names.json (with rich EN/KN metadata), and training_metadata.json.

Run from project root:
  python backend/disease/train_upgraded.py
"""
import argparse
import hashlib
import json
import os
import random
import shutil
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from PIL import Image, ImageFile

ImageFile.LOAD_TRUNCATED_IMAGES = True

SCRIPT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = SCRIPT_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))
import config

DATA_ROOT = SCRIPT_DIR / "data"
RAW_ROOT = DATA_ROOT / "raw"
PROCESSED_ROOT = DATA_ROOT / "processed"
MODELS_DIR = SCRIPT_DIR / "models"

IMAGE_SIZE = 224
SEED = 42
BATCH_SIZE = 32
DEFAULT_MAX_PER_CLASS = 100
DEFAULT_EPOCHS_HEAD = 10
DEFAULT_EPOCHS_FINE = 4


# ------------------------------------------------------------------
# Canonical Label Mapping (PlantDoc -> PlantVillage naming where same)
# ------------------------------------------------------------------
PLANTDOC_MAP = {
    "Apple Scab Leaf": "Apple___Apple_scab",
    "Apple leaf": "Apple___healthy",
    "Apple rust leaf": "Apple___Cedar_apple_rust",
    "Bell_pepper leaf spot": "Pepper,_bell___Bacterial_spot",
    "Bell_pepper leaf": "Pepper,_bell___healthy",
    "Blueberry leaf": "Blueberry___healthy",
    "Cherry leaf": "Cherry_(including_sour)___healthy",
    "Corn Gray leaf spot": "Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot",
    "Corn leaf blight": "Corn_(maize)___Northern_Leaf_Blight",
    "Corn rust leaf": "Corn_(maize)___Common_rust_",
    "Peach leaf": "Peach___healthy",
    "Potato leaf early blight": "Potato___Early_blight",
    "Potato leaf late blight": "Potato___Late_blight",
    "Raspberry leaf": "Raspberry___healthy",
    "Soyabean leaf": "Soybean___healthy",
    "Squash Powdery mildew leaf": "Squash___Powdery_mildew",
    "Strawberry leaf": "Strawberry___healthy",
    "Tomato Early blight leaf": "Tomato___Early_blight",
    "Tomato Septoria leaf spot": "Tomato___Septoria_leaf_spot",
    "Tomato leaf bacterial spot": "Tomato___Bacterial_spot",
    "Tomato leaf late blight": "Tomato___Late_blight",
    "Tomato leaf mosaic virus": "Tomato___Tomato_mosaic_virus",
    "Tomato leaf yellow virus": "Tomato___Tomato_Yellow_Leaf_Curl_Virus",
    "Tomato leaf": "Tomato___healthy",
    "Tomato mold leaf": "Tomato___Leaf_Mold",
    "Tomato two spotted spider mites leaf": "Tomato___Spider_mites Two-spotted_spider_mite",
    "grape leaf black rot": "Grape___Black_rot",
    "grape leaf": "Grape___healthy",
}

FRUITS360_MAP = {
    # Fruits
    "Apple Red 1": ("Apple_Fruit___healthy", "fruit"),
    "Banana 1": ("Banana_Fruit___healthy", "fruit"),
    "Grape Blue 1": ("Grape_Fruit___healthy", "fruit"),
    "Guava 1": ("Guava_Fruit___healthy", "fruit"),
    "Lemon 1": ("Lemon_Fruit___healthy", "fruit"),
    "Mango 1": ("Mango_Fruit___healthy", "fruit"),
    "Orange 1": ("Orange_Fruit___healthy", "fruit"),
    "Papaya 1": ("Papaya_Fruit___healthy", "fruit"),
    "Pomegranate 1": ("Pomegranate_Fruit___healthy", "fruit"),
    "Watermelon 1": ("Watermelon_Fruit___healthy", "fruit"),
    # Vegetables
    "Beetroot 1": ("Beetroot_Vegetable___healthy", "vegetable"),
    "Cabbage white 1": ("Cabbage_Vegetable___healthy", "vegetable"),
    "Carrot 1": ("Carrot_Vegetable___healthy", "vegetable"),
    "Cauliflower 1": ("Cauliflower_Vegetable___healthy", "vegetable"),
    "Corn 1": ("Corn_Vegetable___healthy", "vegetable"),
    "Cucumber 1": ("Cucumber_Vegetable___healthy", "vegetable"),
    "Eggplant 1": ("Brinjal_Vegetable___healthy", "vegetable"),
    "Onion Red 1": ("Onion_Vegetable___healthy", "vegetable"),
    "Pepper Green 1": ("Bell_Pepper_Green_Vegetable___healthy", "vegetable"),
    "Pepper Red 1": ("Bell_Pepper_Red_Vegetable___healthy", "vegetable"),
    "Potato Red 1": ("Potato_Vegetable___healthy", "vegetable"),
    "Tomato 1": ("Tomato_Vegetable___healthy", "vegetable"),
}

CROP_KN_MAP = {
    "apple": "ಸೇಬು",
    "banana": "ಬಾಳೆ",
    "beetroot": "ಬೀಟ್ರೂಟ್",
    "bell pepper": "ದೊಡ್ಡ ಮೆಣಸಿನಕಾಯಿ",
    "pepper, bell": "ದೊಡ್ಡ ಮೆಣಸಿನಕಾಯಿ",
    "blueberry": "ಬ್ಲೂಬೆರ್ರಿ",
    "brinjal": "ಬದನೆಕಾಯಿ",
    "cabbage": "ಎಲೆಕೋಸು",
    "carrot": "ಕ್ಯಾರೆಟ್",
    "cauliflower": "ಹೂಕೋಸು",
    "cherry": "ಚೆರ್ರಿ",
    "corn": "ಮೆಕ್ಕೆಜೋಳ",
    "cucumber": "ಸೌತೆಕಾಯಿ",
    "grape": "ದ್ರಾಕ್ಷಿ",
    "guava": "ಸೀಬೆಹಣ್ಣು",
    "lemon": "ನಿಂಬೆ",
    "mango": "ಮಾವು",
    "onion": "ಈರುಳ್ಳಿ",
    "orange": "ಕಿತ್ತಳೆ",
    "papaya": "ಪಪ್ಪಾಯಿ",
    "peach": "ಪೀಚ್",
    "pomegranate": "ದಾಳಿಂಬೆ",
    "potato": "ಆಲೂಗಡ್ಡೆ",
    "raspberry": "ರಾಸ್‌ಬೆರ್ರಿ",
    "soybean": "ಸೋಯಾಬೀನ್",
    "squash": "ಕುಂಬಳಕಾಯಿ",
    "strawberry": "ಸ್ಟ್ರಾಬೆರ್ರಿ",
    "tomato": "ಟೊಮೇಟೊ",
    "watermelon": "ಕಲ್ಲಂಗಡಿ",
}

VALID_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def infer_metadata(canonical_label: str) -> dict:
    part = "leaf"
    if "_Fruit___" in canonical_label:
        part = "fruit"
    elif "_Vegetable___" in canonical_label:
        part = "vegetable"

    crop_raw, sep, cond_raw = canonical_label.partition("___")
    crop_clean = (
        crop_raw.replace("_Fruit", "")
        .replace("_Vegetable", "")
        .replace("_(including_sour)", "")
        .replace("_(maize)", " (Maize)")
        .replace("_", " ")
        .replace("  ", " ")
        .strip()
    )
    cond_clean = (cond_raw or "healthy").replace("_", " ").replace("  ", " ").strip()
    healthy = "healthy" in cond_clean.lower()

    # Kannada crop label
    c_low = crop_clean.lower()
    crop_kn = crop_clean
    for k, v in sorted(CROP_KN_MAP.items(), key=lambda x: -len(x[0])):
        if k in c_low:
            crop_kn = v
            break
    part_kn = {"leaf": "ಎಲೆ", "fruit": "ಹಣ್ಣು", "vegetable": "ತರಕಾರಿ"}[part]
    cond_kn = f"ಆರೋಗ್ಯಕರ {part_kn}" if healthy else f"{cond_clean} ({part_kn} ರೋಗ)"
    return {
        "crop": crop_clean,
        "condition": cond_clean,
        "part": part,
        "healthy": healthy,
        "kannada_label": f"{crop_kn} — {cond_kn}",
    }


def compute_dhash(img: Image.Image) -> int:
    gray = img.convert("L").resize((9, 8), Image.BILINEAR)
    pixels = np.asarray(gray, dtype=np.int16)
    diff = pixels[:, 1:] > pixels[:, :-1]
    bits = 0
    for b in diff.flatten():
        bits = (bits << 1) | int(b)
    return bits


def collect_raw_items() -> list:
    """Return list of (path, canonical_label, source_name)."""
    items = []

    # 1. Local PlantVillage (existing subset)
    pv_dir = DATA_ROOT / "plantvillage dataset" / "color"
    if pv_dir.exists():
        for cls_dir in sorted(pv_dir.iterdir()):
            if cls_dir.is_dir():
                for p in cls_dir.iterdir():
                    if p.is_file() and p.suffix.lower() in VALID_EXTS:
                        items.append((p, cls_dir.name.strip(), "PlantVillage"))

    # 2. Optional Full PlantVillage (Kaggle emmarex/plantdisease)
    for cand in [RAW_ROOT / "plantvillage_full" / "PlantVillage", RAW_ROOT / "plantvillage_full"]:
        if cand.exists() and cand.is_dir():
            for cls_dir in sorted(cand.iterdir()):
                if cls_dir.is_dir() and "___" in cls_dir.name:
                    for p in cls_dir.iterdir():
                        if p.is_file() and p.suffix.lower() in VALID_EXTS:
                            items.append((p, cls_dir.name.strip(), "PlantVillage-Full"))

    # 3. PlantDoc-Dataset (GitHub)
    pd_root = RAW_ROOT / "PlantDoc-Dataset"
    if pd_root.exists():
        for sub in ("train", "test"):
            sub_dir = pd_root / sub
            if not sub_dir.exists():
                continue
            for cls_dir in sorted(sub_dir.iterdir()):
                if not cls_dir.is_dir():
                    continue
                canon = PLANTDOC_MAP.get(cls_dir.name.strip())
                if not canon:
                    continue
                for p in cls_dir.iterdir():
                    if p.is_file() and p.suffix.lower() in VALID_EXTS:
                        items.append((p, canon, "PlantDoc"))

    # 4. Fruits-360 (GitHub sparse checkout)
    f360_root = RAW_ROOT / "fruits-360"
    if f360_root.exists():
        for sub in ("Training", "Test"):
            sub_dir = f360_root / sub
            if not sub_dir.exists():
                continue
            for cls_dir in sorted(sub_dir.iterdir()):
                if not cls_dir.is_dir():
                    continue
                mapping = FRUITS360_MAP.get(cls_dir.name.strip())
                if not mapping:
                    continue
                canon, _part = mapping
                for p in cls_dir.iterdir():
                    if p.is_file() and p.suffix.lower() in VALID_EXTS:
                        items.append((p, canon, "Fruits-360"))

    # 5. Optional Vegetable Image Dataset (Kaggle)
    veg_root = RAW_ROOT / "vegetable_dataset"
    if veg_root.exists():
        for sub in ("train", "validation", "test"):
            for base in (veg_root / "Vegetable Images" / sub, veg_root / sub):
                if not base.exists():
                    continue
                for cls_dir in sorted(base.iterdir()):
                    if cls_dir.is_dir():
                        c_name = cls_dir.name.strip().replace(" ", "_")
                        canon = f"{c_name}_Vegetable___healthy"
                        for p in cls_dir.iterdir():
                            if p.is_file() and p.suffix.lower() in VALID_EXTS:
                                items.append((p, canon, "Vegetable-Dataset"))

    return items


def preprocess_dedup_split(max_per_class: int) -> dict:
    random.seed(SEED)
    np.random.seed(SEED)

    raw_items = collect_raw_items()
    print(f"[data] Raw image files discovered: {len(raw_items)}")
    src_counts = Counter(s for _, _, s in raw_items)
    for s, c in sorted(src_counts.items()):
        print(f"       - {s}: {c}")

    # Group by canonical class and shuffle per source so capping balances PlantVillage + PlantDoc
    by_class = defaultdict(list)
    for p, label, src in raw_items:
        by_class[label].append((p, src))

    seen_md5 = set()
    seen_dhash = set()
    stats = {
        "raw_total": len(raw_items),
        "raw_by_source": dict(src_counts),
        "corrupt_skipped": 0,
        "exact_dupes_removed": 0,
        "near_dupes_removed": 0,
        "kept_by_source": Counter(),
        "kept_by_class": {},
    }

    if PROCESSED_ROOT.exists():
        shutil.rmtree(PROCESSED_ROOT)
    for split in ("train", "val", "test"):
        (PROCESSED_ROOT / split).mkdir(parents=True, exist_ok=True)

    valid_records = defaultdict(list)  # label -> list[(Image, src, fname)]
    # Cap per class BEFORE resizing if huge (Fruits-360 has ~500+/class), always prioritizing PlantVillage + PlantDoc
    for label in sorted(by_class.keys()):
        candidates = by_class[label]
        # Prefer PlantVillage and PlantDoc first, shuffle within source
        random.shuffle(candidates)
        candidates.sort(key=lambda x: 0 if x[1] in ("PlantVillage", "PlantVillage-Full") else (1 if x[1] == "PlantDoc" else 2))

        kept = []
        for path, src in candidates:
            if len(kept) >= max_per_class:
                break
            try:
                raw_bytes = path.read_bytes()
                if len(raw_bytes) < 512:
                    stats["corrupt_skipped"] += 1
                    continue
                md5 = hashlib.md5(raw_bytes).hexdigest()
                if md5 in seen_md5:
                    stats["exact_dupes_removed"] += 1
                    continue
                with Image.open(path) as im:
                    im = im.convert("RGB")
                    if im.width < 32 or im.height < 32:
                        stats["corrupt_skipped"] += 1
                        continue
                    dh = compute_dhash(im)
                    if dh in seen_dhash:
                        stats["near_dupes_removed"] += 1
                        continue
                    seen_md5.add(md5)
                    seen_dhash.add(dh)
                    resized = im.resize((IMAGE_SIZE, IMAGE_SIZE), Image.BILINEAR)
                    kept.append((resized, src, md5[:12]))
            except Exception:
                stats["corrupt_skipped"] += 1
                continue

        if len(kept) < 3:
            continue
        valid_records[label] = kept
        stats["kept_by_class"][label] = len(kept)
        for _, src, _ in kept:
            stats["kept_by_source"][src] += 1

    # Stratified 70 / 15 / 15 split per class
    split_counts = {"train": 0, "val": 0, "test": 0}
    for label, records in sorted(valid_records.items()):
        random.shuffle(records)
        n = len(records)
        n_test = max(1, int(round(n * 0.15)))
        n_val = max(1, int(round(n * 0.15)))
        n_train = max(1, n - n_val - n_test)
        if n_train + n_val + n_test > n:
            n_train = n - n_val - n_test

        splits = {
            "train": records[:n_train],
            "val": records[n_train:n_train + n_val],
            "test": records[n_train + n_val:],
        }
        for sp_name, sp_list in splits.items():
            out_dir = PROCESSED_ROOT / sp_name / label
            out_dir.mkdir(parents=True, exist_ok=True)
            for idx, (im_obj, src, hshort) in enumerate(sp_list):
                out_file = out_dir / f"{src.lower().replace('-', '_')}_{idx:04d}_{hshort}.jpg"
                im_obj.save(out_file, format="JPEG", quality=92)
                split_counts[sp_name] += 1

    stats["kept_by_source"] = dict(stats["kept_by_source"])
    stats["num_classes"] = len(valid_records)
    stats["total_unique"] = sum(split_counts.values())
    stats["split_counts"] = split_counts
    print(
        f"[data] Cleaned: {stats['total_unique']} unique images across {stats['num_classes']} classes "
        f"(corrupt={stats['corrupt_skipped']}, exact_dupes={stats['exact_dupes_removed']}, "
        f"near_dupes={stats['near_dupes_removed']})"
    )
    print(f"[data] Split: train={split_counts['train']}, val={split_counts['val']}, test={split_counts['test']}")
    return stats


def train_and_evaluate(epochs_head: int, epochs_fine: int, data_stats: dict) -> dict:
    import tensorflow as tf
    from tensorflow.keras import layers
    from sklearn.metrics import classification_report, accuracy_score

    tf.random.set_seed(SEED)
    np.random.seed(SEED)

    train_dir = PROCESSED_ROOT / "train"
    val_dir = PROCESSED_ROOT / "val"
    test_dir = PROCESSED_ROOT / "test"

    train_ds = tf.keras.utils.image_dataset_from_directory(
        str(train_dir), image_size=(IMAGE_SIZE, IMAGE_SIZE), batch_size=BATCH_SIZE, shuffle=True, seed=SEED
    )
    val_ds = tf.keras.utils.image_dataset_from_directory(
        str(val_dir), image_size=(IMAGE_SIZE, IMAGE_SIZE), batch_size=BATCH_SIZE, shuffle=False
    )
    test_ds = tf.keras.utils.image_dataset_from_directory(
        str(test_dir), image_size=(IMAGE_SIZE, IMAGE_SIZE), batch_size=BATCH_SIZE, shuffle=False
    )

    class_names = list(train_ds.class_names)
    num_classes = len(class_names)

    # Compute balanced class weights from train folder counts
    cls_counts = np.array([
        len(list((train_dir / c).glob("*.jpg"))) for c in class_names
    ], dtype=np.float32)
    total_train = float(cls_counts.sum())
    class_weight = {
        i: float(np.clip(total_train / (num_classes * max(cls_counts[i], 1.0)), 0.5, 4.0))
        for i in range(num_classes)
    }

    AUTOTUNE = tf.data.AUTOTUNE
    train_ds = train_ds.prefetch(AUTOTUNE)
    val_ds = val_ds.prefetch(AUTOTUNE)
    test_ds = test_ds.prefetch(AUTOTUNE)

    # Data augmentation layer (applied ONLY during training)
    augment = tf.keras.Sequential([
        layers.RandomFlip("horizontal"),
        layers.RandomRotation(0.08),
        layers.RandomZoom(0.10),
        layers.RandomContrast(0.10),
    ], name="augmentation")

    base = tf.keras.applications.MobileNetV2(
        input_shape=(IMAGE_SIZE, IMAGE_SIZE, 3), include_top=False, weights="imagenet"
    )
    base.trainable = False

    inputs = tf.keras.Input(shape=(IMAGE_SIZE, IMAGE_SIZE, 3))
    x = augment(inputs)
    x = tf.keras.applications.mobilenet_v2.preprocess_input(x)
    x = base(x, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.30)(x)
    outputs = layers.Dense(num_classes, activation="softmax")(x)
    model = tf.keras.Model(inputs, outputs)

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    # Backup previous model artifacts safely before saving upgraded model
    backup_dir = MODELS_DIR / "backup_prev"
    if not backup_dir.exists() and (MODELS_DIR / "disease_mobilenetv2.keras").exists():
        backup_dir.mkdir(parents=True, exist_ok=True)
        for fn in ("disease_mobilenetv2.keras", "class_names.json", "training_metadata.json"):
            src = MODELS_DIR / fn
            if src.exists():
                shutil.copy2(src, backup_dir / fn)

    started_at = time.strftime("%Y-%m-%d %H:%M:%S")
    best_head_path = MODELS_DIR / "upgraded_head_best.keras"
    best_fine_path = MODELS_DIR / "upgraded_finetune_best.keras"

    # Phase 1: Train classification head (frozen MobileNetV2 backbone)
    print(f"\n[train] Phase 1 (Head): {epochs_head} epochs, {num_classes} classes, batch={BATCH_SIZE}")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    hist_head = model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=epochs_head,
        class_weight=class_weight,
        callbacks=[
            tf.keras.callbacks.ModelCheckpoint(str(best_head_path), monitor="val_accuracy", save_best_only=True, mode="max"),
            tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=2, min_lr=1e-5),
            tf.keras.callbacks.EarlyStopping(monitor="val_accuracy", patience=4, restore_best_weights=True),
        ],
        verbose=2,
    )

    if best_head_path.exists():
        model = tf.keras.models.load_model(str(best_head_path))

    # Phase 2: Fine-tune top 30 layers of MobileNetV2 (keep BatchNorm frozen!)
    hist_fine_dict = {}
    if epochs_fine > 0:
        print(f"\n[train] Phase 2 (Fine-tune top 30 layers): {epochs_fine} epochs, lr=1e-5")
        base_layer = next(l for l in model.layers if "mobilenetv2" in l.name.lower())
        base_layer.trainable = True
        for layer in base_layer.layers[:-30]:
            layer.trainable = False
        for layer in base_layer.layers[-30:]:
            if isinstance(layer, tf.keras.layers.BatchNormalization):
                layer.trainable = False
        model.compile(
            optimizer=tf.keras.optimizers.Adam(1e-5),
            loss="sparse_categorical_crossentropy",
            metrics=["accuracy"],
        )
        hist_fine = model.fit(
            train_ds,
            validation_data=val_ds,
            epochs=epochs_fine,
            class_weight=class_weight,
            callbacks=[
                tf.keras.callbacks.ModelCheckpoint(str(best_fine_path), monitor="val_accuracy", save_best_only=True, mode="max"),
                tf.keras.callbacks.EarlyStopping(monitor="val_accuracy", patience=3, restore_best_weights=True),
            ],
            verbose=2,
        )
        hist_fine_dict = {k: [round(float(v), 4) for v in vals] for k, vals in hist_fine.history.items()}
        if best_fine_path.exists():
            # Keep whichever phase had better validation accuracy
            head_best_val = max(hist_head.history["val_accuracy"])
            fine_best_val = max(hist_fine.history["val_accuracy"])
            if fine_best_val >= head_best_val:
                model = tf.keras.models.load_model(str(best_fine_path))
            else:
                print(f"[train] Keeping Phase 1 best (val_acc={head_best_val:.4f} > fine={fine_best_val:.4f})")

    # Final Held-Out Test Evaluation
    print("\n[eval] Evaluating on unseen held-out test set...")
    val_loss, val_acc = model.evaluate(val_ds, verbose=0)
    test_loss, test_acc = model.evaluate(test_ds, verbose=0)

    y_true, y_pred = [], []
    for bx, by in test_ds:
        probs = model.predict(bx, verbose=0)
        y_true.extend(by.numpy().tolist())
        y_pred.extend(np.argmax(probs, axis=1).tolist())

    report = classification_report(
        y_true, y_pred, target_names=class_names, output_dict=True, zero_division=0
    )

    # Per-part & healthy-vs-diseased accuracy on held-out test set
    class_meta = {c: infer_metadata(c) for c in class_names}
    part_correct = defaultdict(int)
    part_total = defaultdict(int)
    hd_correct = 0
    for yt, yp in zip(y_true, y_pred):
        mt = class_meta[class_names[yt]]
        mp = class_meta[class_names[yp]]
        part_total[mt["part"]] += 1
        if yt == yp:
            part_correct[mt["part"]] += 1
        if mt["healthy"] == mp["healthy"]:
            hd_correct += 1

    part_accuracy = {
        p: round(part_correct[p] / max(part_total[p], 1), 4) for p in sorted(part_total.keys())
    }
    healthy_vs_diseased_acc = round(hd_correct / max(len(y_true), 1), 4)

    # Save final upgraded artifacts
    model.save(str(config.MODEL_PATH))

    class_payload = {
        "classes": class_names,
        "image_size": IMAGE_SIZE,
        "dataset": " + ".join(sorted(data_stats["kept_by_source"].keys())),
        "generated_by": "disease/train_upgraded.py",
        "class_metadata": class_meta,
    }
    with open(config.CLASS_NAMES_PATH, "w", encoding="utf-8") as f:
        json.dump(class_payload, f, ensure_ascii=False, indent=2)

    head_hist = {k: [round(float(v), 4) for v in vals] for k, vals in hist_head.history.items()}
    meta = {
        "phase": "head+finetune" if epochs_fine > 0 else "head",
        "num_classes": num_classes,
        "image_size": IMAGE_SIZE,
        "started_at": started_at,
        "finished_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "dataset_stats": data_stats,
        "train_accuracy_last": head_hist["accuracy"][-1],
        "val_accuracy": round(float(val_acc), 4),
        "val_loss": round(float(val_loss), 4),
        "test_accuracy": round(float(test_acc), 4),
        "test_loss": round(float(test_loss), 4),
        "test_samples": len(y_true),
        "macro_f1": round(float(report["macro avg"]["f1-score"]), 4),
        "weighted_f1": round(float(report["weighted avg"]["f1-score"]), 4),
        "part_accuracy": part_accuracy,
        "part_test_counts": dict(part_total),
        "healthy_vs_diseased_accuracy": healthy_vs_diseased_acc,
        "history_head": head_hist,
        "history_finetune": hist_fine_dict,
    }
    with open(config.TRAINING_META_PATH, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    # Print clear summary
    print("=" * 68)
    print(" UPGRADED MOBILENETV2 EVALUATION SUMMARY (HELD-OUT TEST SET)")
    print("=" * 68)
    print(f" Classes: {num_classes} | Unique Images: {data_stats['total_unique']}")
    print(f" Sources: {data_stats['kept_by_source']}")
    print(f" Final Val Accuracy:  {meta['val_accuracy']:.4f} (loss {meta['val_loss']:.4f})")
    print(f" Held-Out Test Acc:   {meta['test_accuracy']:.4f} (loss {meta['test_loss']:.4f}, n={meta['test_samples']})")
    print(f" Macro F1:            {meta['macro_f1']:.4f} | Weighted F1: {meta['weighted_f1']:.4f}")
    print(f" Healthy vs Diseased: {meta['healthy_vs_diseased_accuracy']:.4f}")
    print(f" Per-Part Accuracy:   {meta['part_accuracy']}")
    print("=" * 68)
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-per-class", type=int, default=DEFAULT_MAX_PER_CLASS)
    ap.add_argument("--epochs-head", type=int, default=DEFAULT_EPOCHS_HEAD)
    ap.add_argument("--epochs-fine", type=int, default=DEFAULT_EPOCHS_FINE)
    ap.add_argument("--prep-only", action="store_true")
    args = ap.parse_args()

    stats = preprocess_dedup_split(args.max_per_class)
    if args.prep_only:
        return
    train_and_evaluate(args.epochs_head, args.epochs_fine, stats)


if __name__ == "__main__":
    main()
