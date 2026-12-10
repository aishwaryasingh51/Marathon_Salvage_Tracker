#!/usr/bin/env node
// Validates a v2 salvage data file. Usage: node tools/validate-data.js [path]
const fs = require('fs');
const path = require('path');
const MST = require('../lib.js');

function validateFile(file) {
    let data;
    try { data = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (e) { return { errors: ['cannot read/parse ' + file + ': ' + e.message], data: null }; }
    return { errors: MST.validateData(data), data };
}

if (require.main === module) {
    const file = process.argv[2] || path.join(__dirname, '..', 'data', 'salvage.json');
    const { errors, data } = validateFile(file);
    if (errors.length) {
        console.error('INVALID ' + file + ' (' + errors.length + ' problem' + (errors.length === 1 ? '' : 's') + ')');
        errors.forEach((e) => console.error('  - ' + e));
        process.exit(1);
    }
    console.log('OK ' + file + ': ' + data.items.length + ' items, ' + data.maps.length + ' maps, ' + data.sources.length + ' sources');
}
module.exports = { validateFile };
