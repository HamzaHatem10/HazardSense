"""Pause fine-tuning after the current epoch is saved.   python pause.py"""
import training_state as ts

if __name__ == "__main__":
    print(ts.request_pause()["message"])
