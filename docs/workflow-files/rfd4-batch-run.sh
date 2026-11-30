#!/bin/bash
set -euo pipefail
umask 027
# Slurm copies batch scripts to its spool; the submitter passes the project root explicitly.
root="${2:?campaign root required}"
mode="${1:?pilot or production}"
repo="${PROJECT_ROOT:?Set PROJECT_ROOT to the RFD4 checkout}"
export PROJECT_ROOT="$repo" CLUSTER=local HF_HUB_OFFLINE=1 WANDB_MODE=offline OMP_NUM_THREADS=2
export HF_HOME="${HF_HOME:?Set HF_HOME to the model cache}" DATA_PATH="$root/data_path"
export PYTHONPATH="$root/scripts:$repo/src${PYTHONPATH:+:$PYTHONPATH}"
export TORCHINDUCTOR_CACHE_DIR="$root/cache/torchinductor" TRITON_CACHE_DIR="$root/cache/triton"
export PATH="$repo/.venv/bin:$PATH"
bundle="$HF_HOME/hub/models--nvidia--RFD4-Proteina/snapshots/a06e2509c7033b010fc43614e9fd840303588502"
cd "$root"
if [[ "$mode" == pilot ]]; then
    input="$root/inputs"; work="$root/pilot"; reps=1; seed=42101
else
    test "$mode" = production && test -s "$root/pilot/verified.json"
    all=("$root"/inputs/*.cif); test "${#all[@]}" -eq 8
    input="${all[${SLURM_ARRAY_TASK_ID}]}"; name="$(basename "$input" .cif)"
    work="$root/production/$name"; reps=250; seed=$((84200+SLURM_ARRAY_TASK_ID))
fi
export PATCH_LOG="$work/hotspots"
mkdir -p "$PATCH_LOG" "$DATA_PATH" "$work/results" "$TORCHINDUCTOR_CACHE_DIR" "$TRITON_CACHE_DIR"
hostname
nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader
python "$repo/skills/rfd4-proteina-setup/scripts/preflight.py"
rfd4-generate --config-path "$repo/examples/antibody_design" --config-name vhh \
  "inputs=$input" "out_dir=$work/results" "hf_ckpt_path=$bundle" "num_replicates=$reps" \
  "seed=$seed" batch_size=1 num_workers=0 compile_lengths=null \
  generation.dataset.sampling_transforms.0._target_=campaign_sampling.RecordedNearbyHotspots \
  "hydra.run.dir=$work/hydra" '~metrics'
python "$root/scripts/check_results.py" "$root" "$mode" "$work/results" "${name:-}"
