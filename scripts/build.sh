#!/bin/bash
set -e

echo_error() {
  echo -e "\e[31m$1\e[0m"
}

# function for starting the section
section_start () {
  local section_title="${1}"
  local section_description="${2:-$section_title}"

  echo -e "section_start:`date +%s`:${section_title}[collapsed=true]\r\e[0K${section_description}"
}

# Function for ending the section
section_end () {
  local section_title="${1}"

  echo -e "section_end:`date +%s`:${section_title}\r\e[0K"
}

verify_variables() {
  if [ -z "$CI_REGISTRY_IMAGE" ]; then
    echo_error "CI_REGISTRY_IMAGE is not set"
    exit 1
  fi

  if [ -z "$BUILD_COMMIT_TAG" ]; then
    echo_error "BUILD_COMMIT_TAG is not set"
    exit 1
  fi

  if [ -z "$CACHE_BRANCH_TAG" ]; then
    echo_error "CACHE_BRANCH_TAG is not set"
    exit 1
  fi

  if [ -z "$CACHE_DEFAULT_TAG" ]; then
    echo_error "CACHE_DEFAULT_TAG is not set"
    exit 1
  fi
}

#
# Build docker image for specified target with caching optimizations
#
# Note:
# - When using multiple --cache-from they are checked for a cache hit in the order that user specified.
#   If one of the images produces a cache hit for a command only that image is used for the rest of the build.
# - provenance=false is required to let the image metadata exists on GitLab container registry
# - Use mode=min, since we already try mode=max and publishing cache is too slow (> 1 min)
#
# See also:
# - https://github.com/moby/moby/pull/26839#issuecomment-277383550
# - https://gitlab.com/gitlab-org/gitlab/-/issues/389577
# - https://docs.gitlab.com/ci/docker/docker_layer_caching/
#
build_docker_image() {
  local target=$1
  local image_name=$2
  local cache_to=${3:-}

  section_start "build_${target}" "Building ${image_name} (target: ${target})"

  local cache_to_arg=""
  if [ -n "$cache_to" ]; then
    cache_to_arg="--cache-to type=registry,ref=$CI_REGISTRY_IMAGE/build-cache:$CACHE_BRANCH_TAG,mode=min"
  fi

  (set -x; docker --config ./.docker buildx build \
    --builder builder \
    --cache-from type=registry,ref=$CI_REGISTRY_IMAGE/build-cache:$CACHE_BRANCH_TAG \
    --cache-from type=registry,ref=$CI_REGISTRY_IMAGE/build-cache:$CACHE_DEFAULT_TAG \
    $cache_to_arg \
    --platform=linux/amd64 \
    --build-arg SOURCE_VERSION=$CI_COMMIT_SHORT_SHA \
    --build-arg SENTRY_AUTH_TOKEN=$SENTRY_AUTH_TOKEN \
    --file ./Dockerfile \
    --target $target \
    --tag $CI_REGISTRY_IMAGE/$image_name:$BUILD_COMMIT_TAG \
    --progress=plain \
    --provenance=false \
    --push \
    .)

  section_end "build_${target}"
}

#
# Retag docker image if the commit has a tag
#
# See also: https://docs.docker.com/reference/cli/docker/buildx/imagetools/create/
#
retag_if_release() {
  local image_name=$1

  if [ -n "$CI_COMMIT_TAG" ]; then
    section_start "retag_${image_name}" "Retagging ${image_name} with release tag"

    (set -x; docker --config ./.docker buildx imagetools create \
      --tag $CI_REGISTRY_IMAGE/$image_name:$CI_COMMIT_TAG \
      $CI_REGISTRY_IMAGE/$image_name:$BUILD_COMMIT_TAG)

    section_end "retag_${image_name}"
  fi
}

#
# Check if ops image should be built (main branch or tag)
#
should_build_ops() {
  if [ -n "$CI_COMMIT_TAG" ]; then
    return 0
  fi

  if [ "$CI_COMMIT_BRANCH" = "$CI_DEFAULT_BRANCH" ]; then
    return 0
  fi

  return 1
}

main() {
  verify_variables

  local target="${BUILD_TARGET:-all}"

  if [ "$target" = "runner" ] || [ "$target" = "all" ]; then
    build_docker_image "runner" "airline-rag" "push-cache"
    retag_if_release "airline-rag"
  fi

  if [ "$target" = "ops" ] || [ "$target" = "all" ]; then
    if should_build_ops; then
      build_docker_image "ops" "airline-rag-ops"
      retag_if_release "airline-rag-ops"

      section_start "retag_ops_latest" "Tagging airline-rag-ops:latest"
      (set -x; docker --config ./.docker buildx imagetools create \
        --tag $CI_REGISTRY_IMAGE/airline-rag-ops:latest \
        $CI_REGISTRY_IMAGE/airline-rag-ops:$BUILD_COMMIT_TAG)
      section_end "retag_ops_latest"
    fi
  fi
}

main
