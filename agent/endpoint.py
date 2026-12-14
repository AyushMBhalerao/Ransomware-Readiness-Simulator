"""Opt-in observer: no file contents, encryption, deletion, or remote commands."""
import argparse
import os
import queue
import time
from pathlib import Path
import requests
from watchdog.events import FileSystemEventHandler
from watchdog.observers import Observer

parser = argparse.ArgumentParser()
parser.add_argument('--directory', required=True, help='Authorized directory only')
parser.add_argument('--endpoint-id', required=True)
parser.add_argument('--server', default='http://localhost:3000')
parser.add_argument('--consent', action='store_true', required=True)
args = parser.parse_args()
root = Path(args.directory).resolve(strict=True)
if not root.is_dir() or root == Path(root.anchor) or root == Path.home():
    parser.error('Choose a specific authorized test directory')
if not args.server.startswith('https://') and not args.server.startswith(('http://localhost:', 'http://127.0.0.1:')):
    parser.error('Remote telemetry requires HTTPS')
token = os.environ['ENDPOINT_TOKEN']
pending = queue.Queue(maxsize=5000)

class Handler(FileSystemEventHandler):
    def on_any_event(self, event):
        kind = {'created': 'CREATE', 'modified': 'MODIFY', 'deleted': 'DELETE', 'moved': 'RENAME'}.get(event.event_type)
        if event.is_directory or not kind:
            return
        path = Path(getattr(event, 'dest_path', '') or event.src_path)
        try:
            relative = path.resolve().relative_to(root)
        except ValueError:
            return
        # Send relative paths only, never file contents.
        try:
            pending.put_nowait({'event_type': kind, 'file_path': str(relative)[:255], 'timestamp': time.time()})
        except queue.Full:
            print('Telemetry buffer full; event dropped', flush=True)

observer = Observer()
observer.schedule(Handler(), str(root), recursive=True)
observer.start()
batch = []
try:
    while True:
        time.sleep(10)
        if not batch:
            while len(batch) < 500:
                try: batch.append(pending.get_nowait())
                except queue.Empty: break
        if not batch:
            continue
        try:
            response = requests.post(args.server.rstrip('/') + '/api/intelligence/telemetry',
                headers={'Authorization': 'Bearer ' + token},
                json={'endpoint_id': args.endpoint_id, 'events': batch, 'window_seconds': 10}, timeout=20)
            if response.status_code in (401, 403):
                raise SystemExit('Token expired or rejected; authenticate again')
            response.raise_for_status()
            batch = []
        except requests.RequestException as error:
            print('Delivery failed; retained batch will retry:', error, flush=True)
except KeyboardInterrupt:
    pass
finally:
    observer.stop()
    observer.join()
