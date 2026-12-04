const path = require('node:path');
const fs = require('node:fs/promises');

const uploadsDirectory = path.join(__dirname, '../../uploads');
const imageTypes = new Map([
    ['.png', 'image/png'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
    ['.gif', 'image/gif']
]);

function storedImageName(storedPath) {
    if (typeof storedPath !== 'string') return null;

    const name = path.win32.basename(storedPath);
    const extension = path.extname(name).toLowerCase();
    return /^[a-zA-Z0-9_-]+\.[a-zA-Z]+$/.test(name) && imageTypes.has(extension) ? name : null;
}

async function removeStoredImage(storedPath) {
    const name = storedImageName(storedPath);
    if (!name) return;

    try {
        await fs.rm(path.join(uploadsDirectory, name), { force: true });
    } catch (error) {
        console.error('Falha ao remover imagem de perfil:', error.code);
    }
}

module.exports = { uploadsDirectory, imageTypes, storedImageName, removeStoredImage };
