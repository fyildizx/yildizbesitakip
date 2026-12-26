// Minimal Office Open XML workbook writer. Cells containing text stay text in Excel.
const BesiExcel = (() => {
    const encoder = new TextEncoder();
    const xml = value => String(value ?? '')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
        .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const pack = 'http://schemas.openxmlformats.org/package/2006';
    const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    const crcTable = Array.from({ length: 256 }, (_, byte) => {
        for (let bit = 0; bit < 8; bit++) byte = (byte >>> 1) ^ ((byte & 1) ? 0xedb88320 : 0);
        return byte >>> 0;
    });

    function zip(files) {
        const parts = [];
        const directory = [];
        let offset = 0;
        let directorySize = 0;
        for (const [name, content] of Object.entries(files)) {
            const path = encoder.encode(name);
            const data = encoder.encode(content);
            let crc = 0xffffffff;
            for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
            crc = (crc ^ 0xffffffff) >>> 0;

            const local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034b50, true);
            local.setUint16(4, 20, true);
            local.setUint16(12, 33, true);
            local.setUint32(14, crc, true);
            local.setUint32(18, data.length, true);
            local.setUint32(22, data.length, true);
            local.setUint16(26, path.length, true);
            parts.push(local.buffer, path, data);

            const entry = new DataView(new ArrayBuffer(46));
            entry.setUint32(0, 0x02014b50, true);
            entry.setUint16(4, 20, true);
            entry.setUint16(6, 20, true);
            entry.setUint16(14, 33, true);
            entry.setUint32(16, crc, true);
            entry.setUint32(20, data.length, true);
            entry.setUint32(24, data.length, true);
            entry.setUint16(28, path.length, true);
            entry.setUint32(42, offset, true);
            directory.push(entry.buffer, path);

            offset += local.byteLength + path.length + data.length;
            directorySize += entry.byteLength + path.length;
        }

        const end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true);
        end.setUint16(8, directory.length / 2, true);
        end.setUint16(10, directory.length / 2, true);
        end.setUint32(12, directorySize, true);
        end.setUint32(16, offset, true);
        return new Blob([...parts, ...directory, end.buffer], { type: mime });
    }

    function workbook(rows) {
        const cell = value => typeof value === 'number' && Number.isFinite(value)
            ? `<c><v>${value}</v></c>`
            : `<c t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
        const sheet = rows.map((row, index) => `<row r="${index + 1}">${row.map(cell).join('')}</row>`).join('');
        return zip({
            '[Content_Types].xml': `<Types xmlns="${pack}/content-types">
                <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
                <Default Extension="xml" ContentType="application/xml"/>
                <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
                <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
            </Types>`,
            '_rels/.rels': `<Relationships xmlns="${pack}/relationships"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
            'xl/workbook.xml': `<workbook xmlns="${main}" xmlns:r="${office}"><sheets><sheet name="BesiTakip" sheetId="1" r:id="rId1"/></sheets></workbook>`,
            'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${pack}/relationships"><Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
            'xl/worksheets/sheet1.xml': `<worksheet xmlns="${main}"><sheetData>${sheet}</sheetData></worksheet>`
        });
    }

    function download(name, rows) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(workbook(rows));
        link.download = name + '.xlsx';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
    return { workbook, download };
})();
