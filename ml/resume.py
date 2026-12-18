"""Start or resume fine-tuning in the background.   python resume.py"""
import training_state as ts

if __name__ == "__main__":
    print(ts.start_training_process()["message"])
    print("Check progress with: status.cmd")
