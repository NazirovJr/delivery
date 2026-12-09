import io

from django.apps import apps
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand
from PIL import Image

from apps.core.images import COMPRESSED_FIELDS, HEAVY_BYTES, MAX_SIDE, compress_image

MIN_SAVING = 0.85  # rewrite only when the result is at least 15% smaller, so a second run changes nothing


class Command(BaseCommand):
    help = "Shrink stored catalog images that are over 1280 px or about 300 KB. File names and paths stay the same."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="only print what would be done")

    def handle(self, *args, dry_run=False, **options):
        done = saved = 0
        seen = set()
        for label, fields in COMPRESSED_FIELDS.items():
            model = apps.get_model(label)
            for field in fields:
                for name in model.objects.exclude(**{field: ""}).values_list(field, flat=True).iterator():
                    if name in seen or not default_storage.exists(name):
                        continue
                    seen.add(name)
                    gain = self._recompress(name, dry_run)
                    if gain:
                        done += 1
                        saved += gain
        verb = "would shrink" if dry_run else "shrunk"
        self.stdout.write(f"{verb} {done} files, saving {saved / 1024 / 1024:.1f} MB")

    def _recompress(self, name, dry_run):
        with default_storage.open(name, "rb") as f:
            data = f.read()
        try:
            with Image.open(io.BytesIO(data)) as img:
                big = max(img.size) > MAX_SIDE
        except (OSError, SyntaxError, Image.DecompressionBombError):
            return 0
        if not big and len(data) <= HEAVY_BYTES:
            return 0
        try:
            new, _ext = compress_image(data, keep_format=True)
        except ValueError:
            return 0
        if len(new) > len(data) * MIN_SAVING:
            return 0
        self.stdout.write(f"{name}: {len(data) // 1024} KB -> {len(new) // 1024} KB")
        if not dry_run:
            default_storage.delete(name)
            default_storage.save(name, ContentFile(new))
        return len(data) - len(new)
