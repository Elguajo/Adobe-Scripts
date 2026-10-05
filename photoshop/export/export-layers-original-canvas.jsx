#target photoshop

(function () {

    if (app.documents.length === 0) {
        alert("Открой PSD-файл перед запуском.");
        return;
    }

    var sourceDoc = app.activeDocument;

    // true  = экспортировать только видимые слои
    // false = экспортировать все слои, включая скрытые
    var EXPORT_ONLY_VISIBLE = true;

    // Добавлять имена родительских групп в имя файла.
    // Например: UI__Buttons__Play.png
    var INCLUDE_GROUP_PATH_IN_FILENAME = true;

    // true  = обрезать прозрачные поля по фактическим границам слоя
    // false = сохранять полный размер исходного документа
    var TRIM_TO_LAYER_BOUNDS = true;

    var outputFolder = Folder.selectDialog(
        "Выберите папку для экспорта PNG"
    );

    if (!outputFolder) return;

    var oldUnits = app.preferences.rulerUnits;
    app.preferences.rulerUnits = Units.PIXELS;

    var layers = [];

    function collectLayers(container, parentPath) {
        for (var i = 0; i < container.layers.length; i++) {
            var layer = container.layers[i];

            if (layer.typename === "ArtLayer") {
                if (layer.isBackgroundLayer) continue;
                if (EXPORT_ONLY_VISIBLE && !layer.visible) continue;

                var exportName = layer.name;

                if (INCLUDE_GROUP_PATH_IN_FILENAME && parentPath) {
                    exportName = parentPath + "__" + layer.name;
                }

                layers.push({
                    layer: layer,
                    exportName: exportName
                });

            } else if (layer.typename === "LayerSet") {
                if (EXPORT_ONLY_VISIBLE && !layer.visible) continue;

                var nextPath = parentPath
                    ? parentPath + "__" + layer.name
                    : layer.name;

                collectLayers(layer, nextPath);
            }
        }
    }

    function sanitizeFilename(name) {
        return name
            .replace(/[\\\/:*?"<>|]/g, "_")
            .replace(/^\s+|\s+$/g, "");
    }

    function uniqueFile(folder, baseName) {
        var file = new File(folder.fsName + "/" + baseName + ".png");
        var counter = 2;

        while (file.exists) {
            file = new File(
                folder.fsName + "/" + baseName + "_" + counter + ".png"
            );
            counter++;
        }

        return file;
    }

    function hasRenderableBounds(layer) {
        try {
            var b = layer.bounds;

            var left = b[0].as("px");
            var top = b[1].as("px");
            var right = b[2].as("px");
            var bottom = b[3].as("px");

            return (right - left) > 0 && (bottom - top) > 0;
        } catch (e) {
            return false;
        }
    }

    function createTempDocument(name) {
        return app.documents.add(
            sourceDoc.width,
            sourceDoc.height,
            sourceDoc.resolution,
            name,
            NewDocumentMode.RGB,
            DocumentFill.TRANSPARENT
        );
    }

    function exportPng(doc, file) {
        var exportOptions = new ExportOptionsSaveForWeb();

        exportOptions.format = SaveDocumentType.PNG;
        exportOptions.PNG8 = false;
        exportOptions.transparency = true;
        exportOptions.interlaced = false;
        exportOptions.includeProfile = false;

        doc.exportDocument(
            file,
            ExportType.SAVEFORWEB,
            exportOptions
        );
    }

    collectLayers(sourceDoc, "");

    if (layers.length === 0) {
        app.preferences.rulerUnits = oldUnits;
        alert("Нет подходящих слоёв.");
        return;
    }

    var exportedCount = 0;
    var skippedCount = 0;

    try {
        for (var i = 0; i < layers.length; i++) {

            var item = layers[i];
            var sourceLayer = item.layer;

            app.activeDocument = sourceDoc;

            var tempDoc = createTempDocument(sourceLayer.name);

            app.activeDocument = sourceDoc;

            var newLayer = sourceLayer.duplicate(
                tempDoc,
                ElementPlacement.PLACEATBEGINNING
            );

            app.activeDocument = tempDoc;
            tempDoc.activeLayer = newLayer;
            newLayer.visible = true;

            // Слой НЕ масштабируется.
            // В режиме TRIM_TO_LAYER_BOUNDS прозрачный холст
            // обрезается точно по фактическим границам содержимого слоя.
            if (!hasRenderableBounds(newLayer)) {
                tempDoc.close(SaveOptions.DONOTSAVECHANGES);
                skippedCount++;
                continue;
            }

            if (TRIM_TO_LAYER_BOUNDS) {
                tempDoc.trim(
                    TrimType.TRANSPARENT,
                    true,
                    true,
                    true,
                    true
                );
            }

            var safeName = sanitizeFilename(item.exportName);

            if (!safeName) {
                safeName = "layer_" + (i + 1);
            }

            var outputFile = uniqueFile(
                outputFolder,
                safeName
            );

            exportPng(tempDoc, outputFile);

            tempDoc.close(SaveOptions.DONOTSAVECHANGES);

            exportedCount++;
        }

        alert(
            "Готово!\n\n" +
            "Экспортировано: " + exportedCount +
            "\nПропущено пустых слоёв: " + skippedCount +
            "\nРазмер PNG: " +
            (TRIM_TO_LAYER_BOUNDS
                ? "по границам содержимого слоя"
                : "как у исходного документа") +
            "\nМасштабирование: нет" +
            "\nФон: прозрачный"
        );

    } catch (e) {

        alert(
            "Ошибка:\n" +
            e.message +
            "\nСтрока: " +
            e.line
        );

    } finally {

        app.preferences.rulerUnits = oldUnits;

        if (app.documents.length > 0) {
            app.activeDocument = sourceDoc;
        }
    }

})();
